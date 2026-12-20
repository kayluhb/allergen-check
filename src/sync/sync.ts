import type { SQLiteDatabase } from 'expo-sqlite';
import { AppState } from 'react-native';

import { collapseBarcodeDuplicates, deleteCheckByUid, fromRow, type CheckRow } from '../db/checks';
import { getDb, notifyRemoteChange, onLocalChange } from '../db/db';
import { getSyncConfig, type SyncConfig } from '../secure';
import { fetchWithTimeout } from '../services/http';
import type { Changes, SyncRequest, SyncResponse } from './protocol';

/** Rows per request; checks carry the full ingredient list and AI review, so they go in smaller batches. */
const BATCH = { checks: 50, terms: 500, products: 200, settings: 100 };
const DEBOUNCE_MS = 3_000;
const SYNC_TIMEOUT_MS = 30_000;

export type SyncStatus = { syncing: boolean; lastSyncedAt: string | null; error: string | null };

let status: SyncStatus = { syncing: false, lastSyncedAt: null, error: null };
const statusListeners = new Set<(s: SyncStatus) => void>();

export const getSyncStatus = () => status;

export function onSyncStatus(fn: (s: SyncStatus) => void): () => void {
  statusListeners.add(fn);
  return () => {
    statusListeners.delete(fn);
  };
}

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  statusListeners.forEach((fn) => fn(status));
}

const getState = async (db: SQLiteDatabase, key: string) =>
  (await db.getFirstAsync<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', [key]))?.value ?? null;

const setState = (db: SQLiteDatabase, key: string, value: string) =>
  db.runAsync('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', [key, value]);

type Synced = { uid: string; updated_at: string };
type TermRow = Synced & { allergen: string; term: string; level: 'definite' | 'check'; requires_fragrance_toggle: number };
type ProductRow = { barcode: string; product_name: string | null; brand: string | null; ingredients_text: string; source: 'obf' | 'photo'; updated_at: string };
type SettingRow = { key: string; value: string; updated_at: string };

/** Reads up to one batch of unsynced rows; `more` is true when another batch is waiting. */
async function collect(db: SQLiteDatabase): Promise<{ changes: Changes; more: boolean }> {
  const dirty = <T>(table: string, limit: number) => db.getAllAsync<T>(`SELECT * FROM ${table} WHERE dirty = 1 LIMIT ?`, [limit + 1]);
  const [checks, terms, products, settings, deletes] = await Promise.all([
    dirty<CheckRow & Synced>('checks', BATCH.checks),
    dirty<TermRow>('allergen_terms', BATCH.terms),
    dirty<ProductRow>('products_cache', BATCH.products),
    dirty<SettingRow>('settings', BATCH.settings),
    db.getAllAsync<{ tbl: string; uid: string }>('SELECT * FROM sync_deletes'),
  ]);
  const more =
    checks.length > BATCH.checks || terms.length > BATCH.terms || products.length > BATCH.products || settings.length > BATCH.settings;
  return {
    more,
    changes: {
      checks: checks.slice(0, BATCH.checks).map((r) => {
        const { id: _id, photoPath: _photo, ...check } = fromRow(r);
        return { ...check, uid: r.uid, updatedAt: r.updated_at };
      }),
      terms: terms.slice(0, BATCH.terms).map((r) => ({
        uid: r.uid,
        allergen: r.allergen,
        term: r.term,
        level: r.level,
        requiresFragranceToggle: r.requires_fragrance_toggle === 1,
        updatedAt: r.updated_at,
      })),
      products: products.slice(0, BATCH.products).map((r) => ({
        barcode: r.barcode,
        productName: r.product_name,
        brand: r.brand,
        ingredientsText: r.ingredients_text,
        source: r.source,
        updatedAt: r.updated_at,
      })),
      settings: settings.slice(0, BATCH.settings).map((r) => ({ key: r.key, value: r.value, updatedAt: r.updated_at })),
      deletedChecks: deletes.filter((d) => d.tbl === 'checks').map((d) => d.uid),
      deletedTerms: deletes.filter((d) => d.tbl === 'allergen_terms').map((d) => d.uid),
    },
  };
}

/** A remote row replaces the local one unless the local one has a newer unsynced edit. */
const KEEP_NEWER_LOCAL = (table: string) => `WHERE ${table}.dirty = 0 OR excluded.updated_at >= ${table}.updated_at`;

async function apply(db: SQLiteDatabase, c: Changes): Promise<void> {
  for (const r of c.checks) {
    await db.runAsync(
      `INSERT INTO checks (uid, created_at, source, barcode, product_name, brand, ingredients_text, verdict, matches_json, gemini_json, updated_at, dirty)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT (uid) DO UPDATE SET created_at = excluded.created_at, source = excluded.source, barcode = excluded.barcode,
         product_name = excluded.product_name, brand = excluded.brand, ingredients_text = excluded.ingredients_text, verdict = excluded.verdict,
         matches_json = excluded.matches_json, gemini_json = excluded.gemini_json, updated_at = excluded.updated_at, dirty = 0
       ${KEEP_NEWER_LOCAL('checks')}`,
      [
        r.uid,
        r.createdAt,
        r.source,
        r.barcode,
        r.productName,
        r.brand,
        r.ingredientsText,
        r.verdict,
        JSON.stringify(r.matches),
        JSON.stringify(r.gemini),
        r.updatedAt,
      ],
    );
  }
  for (const r of c.terms) {
    await db.runAsync(
      `INSERT INTO allergen_terms (uid, allergen, term, level, requires_fragrance_toggle, updated_at, dirty) VALUES (?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT (uid) DO UPDATE SET allergen = excluded.allergen, term = excluded.term, level = excluded.level,
         requires_fragrance_toggle = excluded.requires_fragrance_toggle, updated_at = excluded.updated_at, dirty = 0
       ${KEEP_NEWER_LOCAL('allergen_terms')}`,
      [r.uid, r.allergen, r.term, r.level, r.requiresFragranceToggle ? 1 : 0, r.updatedAt],
    );
  }
  for (const r of c.products) {
    await db.runAsync(
      `INSERT INTO products_cache (barcode, product_name, brand, ingredients_text, source, updated_at, dirty) VALUES (?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT (barcode) DO UPDATE SET product_name = excluded.product_name, brand = excluded.brand,
         ingredients_text = excluded.ingredients_text, source = excluded.source, updated_at = excluded.updated_at, dirty = 0
       ${KEEP_NEWER_LOCAL('products_cache')}`,
      [r.barcode, r.productName, r.brand, r.ingredientsText, r.source, r.updatedAt],
    );
  }
  for (const r of c.settings) {
    await db.runAsync(
      `INSERT INTO settings (key, value, updated_at, dirty) VALUES (?, ?, ?, 0)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, dirty = 0
       ${KEEP_NEWER_LOCAL('settings')}`,
      [r.key, r.value, r.updatedAt],
    );
  }
  for (const uid of c.deletedChecks) await deleteCheckByUid(db, uid);
  for (const uid of c.deletedTerms) await db.runAsync('DELETE FROM allergen_terms WHERE uid = ?', [uid]);
}

/** Clears the upload flag on rows the server now has, unless they were edited again while the request was out. */
async function markClean(db: SQLiteDatabase, c: Changes): Promise<void> {
  for (const r of c.checks) await db.runAsync('UPDATE checks SET dirty = 0 WHERE uid = ? AND updated_at = ?', [r.uid, r.updatedAt]);
  for (const r of c.terms) await db.runAsync('UPDATE allergen_terms SET dirty = 0 WHERE uid = ? AND updated_at = ?', [r.uid, r.updatedAt]);
  for (const r of c.products) {
    await db.runAsync('UPDATE products_cache SET dirty = 0 WHERE barcode = ? AND updated_at = ?', [r.barcode, r.updatedAt]);
  }
  for (const r of c.settings) await db.runAsync('UPDATE settings SET dirty = 0 WHERE key = ? AND updated_at = ?', [r.key, r.updatedAt]);
  for (const uid of c.deletedChecks) await db.runAsync("DELETE FROM sync_deletes WHERE tbl = 'checks' AND uid = ?", [uid]);
  for (const uid of c.deletedTerms) await db.runAsync("DELETE FROM sync_deletes WHERE tbl = 'allergen_terms' AND uid = ?", [uid]);
}

async function post(cfg: SyncConfig, body: SyncRequest): Promise<SyncResponse> {
  const res = await fetchWithTimeout(
    fetch,
    `${cfg.url}/api/sync`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.token}` },
      body: JSON.stringify(body),
    },
    SYNC_TIMEOUT_MS,
  );
  if (res.status === 401) throw new Error('The website rejected the access token.');
  if (!res.ok) throw new Error(`The website returned an error (${res.status}).`);
  return (await res.json()) as SyncResponse;
}

const hasRows = (c: Changes) => Object.values(c).some((rows) => rows.length > 0);

async function runSync(): Promise<void> {
  const cfg = await getSyncConfig();
  if (!cfg) return;
  const db = await getDb();
  let since = Number((await getState(db, 'rev')) ?? 0);
  let received = false;
  for (let more = true; more; ) {
    const batch = await collect(db);
    more = batch.more;
    const res = await post(cfg, { since, changes: batch.changes });
    await db.withTransactionAsync(async () => {
      await apply(db, res.changes);
      await markClean(db, batch.changes);
      await setState(db, 'rev', String(res.rev));
    });
    await collapseBarcodeDuplicates(db);
    received ||= hasRows(res.changes);
    since = res.rev;
  }
  const lastSyncedAt = new Date().toISOString();
  await setState(db, 'last_synced_at', lastSyncedAt);
  setStatus({ lastSyncedAt, error: null });
  if (received) notifyRemoteChange();
}

let running: Promise<void> | null = null;
let again = false;

/** Uploads local changes and downloads the website's. Calls made while a sync is running queue one more pass. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  setStatus({ syncing: true });
  running = (async () => {
    try {
      do {
        again = false;
        await runSync();
      } while (again);
    } catch (e) {
      setStatus({ error: e instanceof Error ? e.message : String(e) });
      throw e;
    } finally {
      running = null;
      setStatus({ syncing: false });
    }
  })();
  return running;
}

/** Marks every row for upload and forgets the server position, for when the phone is pointed at a new website. */
export async function resetSync(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const table of ['checks', 'allergen_terms', 'products_cache', 'settings']) await db.runAsync(`UPDATE ${table} SET dirty = 1`);
    await db.runAsync('DELETE FROM sync_state');
  });
  setStatus({ lastSyncedAt: null, error: null });
}

/** Syncs now, whenever the app comes back to the foreground, and shortly after each local edit. Returns a stop function. */
export function startAutoSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const kick = () => {
    syncNow().catch(() => {});
  };
  getDb()
    .then((db) => getState(db, 'last_synced_at'))
    .then((lastSyncedAt) => setStatus({ lastSyncedAt }));
  kick();
  const stopLocal = onLocalChange(() => {
    clearTimeout(timer);
    timer = setTimeout(kick, DEBOUNCE_MS);
  });
  const appState = AppState.addEventListener('change', (s) => {
    if (s === 'active') kick();
  });
  return () => {
    clearTimeout(timer);
    stopLocal();
    appState.remove();
  };
}
