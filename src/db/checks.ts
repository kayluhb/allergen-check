import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { barcodeCandidates, canonicalBarcode } from '../core/barcode';
import type { CheckRecord } from '../core/types';
import { getDb, NEW_UID, notifyLocalChange, now } from './db';

export type CheckRow = {
  id: number;
  created_at: string;
  updated_at: string | null;
  source: CheckRecord['source'];
  barcode: string | null;
  product_name: string | null;
  brand: string | null;
  ingredients_text: string;
  verdict: CheckRecord['verdict'];
  matches_json: string;
  gemini_json: string;
  photo_path: string | null;
};

export const fromRow = (r: CheckRow): CheckRecord => ({
  id: r.id,
  createdAt: r.created_at,
  updatedAt: r.updated_at ?? r.created_at,
  source: r.source,
  barcode: r.barcode,
  productName: r.product_name,
  brand: r.brand,
  ingredientsText: r.ingredients_text,
  verdict: r.verdict,
  matches: JSON.parse(r.matches_json),
  gemini: JSON.parse(r.gemini_json),
  photoPath: r.photo_path,
});

/** Deletes a label photo file once no check still uses it. */
async function removePhotoIfUnused(db: SQLiteDatabase, photoPath: string | null): Promise<void> {
  if (!photoPath) return;
  const stillUsed = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM checks WHERE photo_path = ?', [photoPath]);
  if ((stillUsed?.n ?? 0) > 0) return;
  const photo = new File(photoPath);
  if (photo.exists) photo.delete();
}

/**
 * Keeps only the newest check per product and queues the older ones for deletion, locally and on the website.
 * Clears duplicates left by the old scan history, and by remote changes that land during sync.
 */
export async function collapseBarcodeDuplicates(db: SQLiteDatabase): Promise<void> {
  const rows = await db.getAllAsync<{ uid: string; barcode: string }>(
    'SELECT uid, barcode FROM checks WHERE barcode IS NOT NULL ORDER BY created_at DESC, id DESC',
  );
  const seen = new Set<string>();
  const extras = rows.filter((r) => {
    const product = canonicalBarcode(r.barcode);
    if (seen.has(product)) return true;
    seen.add(product);
    return false;
  });
  if (extras.length === 0) return;
  for (const r of extras) {
    await db.runAsync("INSERT OR IGNORE INTO sync_deletes (tbl, uid) VALUES ('checks', ?)", [r.uid]);
    await deleteCheckByUid(db, r.uid);
  }
  notifyLocalChange();
}

// Opens the database and collapses old duplicates once per app session, before the first read or write.
let ready: Promise<SQLiteDatabase> | null = null;
const checksDb = () =>
  (ready ??= getDb().then(async (db) => {
    await collapseBarcodeDuplicates(db);
    return db;
  }));

export async function saveCheck(r: CheckRecord, existingId?: number): Promise<number> {
  const db = await checksDb();
  const barcodes = r.barcode ? barcodeCandidates(r.barcode) : [];
  const existing =
    (existingId !== undefined
      ? await db.getFirstAsync<{ id: number; photo_path: string | null }>('SELECT id, photo_path FROM checks WHERE id = ?', [existingId])
      : null) ??
    (barcodes.length > 0
      ? await db.getFirstAsync<{ id: number; photo_path: string | null }>(
          `SELECT id, photo_path FROM checks WHERE barcode IN (${barcodes.map(() => '?').join(', ')}) ORDER BY created_at DESC, id DESC LIMIT 1`,
          barcodes,
        )
      : null);

  const fields = [
    r.source,
    r.barcode,
    r.productName,
    r.brand,
    r.ingredientsText,
    r.verdict,
    JSON.stringify(r.matches),
    JSON.stringify(r.gemini),
    r.photoPath,
  ];

  // A re-check keeps the original createdAt and only moves updated_at.
  if (existing) {
    await db.runAsync(
      `UPDATE checks SET source = ?, barcode = ?, product_name = ?, brand = ?, ingredients_text = ?, verdict = ?,
         matches_json = ?, gemini_json = ?, photo_path = ?, updated_at = ?, dirty = 1 WHERE id = ?`,
      [...fields, now(), existing.id],
    );
    if (existing.photo_path !== r.photoPath) await removePhotoIfUnused(db, existing.photo_path);
    notifyLocalChange();
    return existing.id;
  }

  const result = await db.runAsync(
    `INSERT INTO checks (created_at, source, barcode, product_name, brand, ingredients_text, verdict, matches_json, gemini_json, photo_path, uid, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${NEW_UID}, ?)`,
    [r.createdAt, ...fields, now()],
  );
  notifyLocalChange();
  return result.lastInsertRowId;
}

export async function getCheck(id: number): Promise<CheckRecord | null> {
  const db = await checksDb();
  const row = await db.getFirstAsync<CheckRow>('SELECT * FROM checks WHERE id = ?', [id]);
  return row ? fromRow(row) : null;
}

/** The saved check for a product's barcode, if it has been checked before. */
export async function getCheckByBarcode(barcode: string): Promise<CheckRecord | null> {
  const db = await checksDb();
  const candidates = barcodeCandidates(barcode);
  const row = await db.getFirstAsync<CheckRow>(
    `SELECT * FROM checks WHERE barcode IN (${candidates.map(() => '?').join(', ')}) ORDER BY created_at DESC, id DESC LIMIT 1`,
    candidates,
  );
  return row ? fromRow(row) : null;
}

/** Updates the product name and brand on the check and every other check of the same barcode. */
export async function renameCheck(id: number, productName: string | null, brand: string | null): Promise<void> {
  const db = await checksDb();
  await db.runAsync(
    'UPDATE checks SET product_name = ?, brand = ?, updated_at = ?, dirty = 1 WHERE id = ? OR barcode = (SELECT barcode FROM checks WHERE id = ?)',
    [productName, brand, now(), id, id],
  );
  notifyLocalChange();
}

export type CheckSort = 'updated' | 'created' | 'alpha';

const SORT_SQL: Record<CheckSort, string> = {
  updated: 'COALESCE(updated_at, created_at) DESC, id DESC',
  created: 'created_at DESC, id DESC',
  alpha: "LOWER(COALESCE(NULLIF(TRIM(product_name), ''), brand, barcode, '')) ASC, id DESC",
};

export async function listChecks(opts: { query?: string; limit?: number; sort?: CheckSort } = {}): Promise<CheckRecord[]> {
  const db = await checksDb();
  const limit = opts.limit ?? 500;
  const query = opts.query?.trim();
  const orderBy = SORT_SQL[opts.sort ?? 'updated'];
  const rows = query
    ? await db.getAllAsync<CheckRow>(
        `SELECT * FROM checks WHERE product_name LIKE ? OR brand LIKE ? ORDER BY ${orderBy} LIMIT ?`,
        [`%${query}%`, `%${query}%`, limit],
      )
    : await db.getAllAsync<CheckRow>(`SELECT * FROM checks ORDER BY ${orderBy} LIMIT ?`, [limit]);
  return rows.map(fromRow);
}

/** Deletes the check and its label photo, and queues the delete for sync. */
export async function deleteCheck(id: number): Promise<void> {
  const db = await checksDb();
  const row = await db.getFirstAsync<{ uid: string }>('SELECT uid FROM checks WHERE id = ?', [id]);
  if (!row) return;
  await db.runAsync("INSERT OR IGNORE INTO sync_deletes (tbl, uid) VALUES ('checks', ?)", [row.uid]);
  await deleteCheckByUid(db, row.uid);
  notifyLocalChange();
}

/** Deletes one check. A label photo shared with another check stays until its last check is gone. */
export async function deleteCheckByUid(db: SQLiteDatabase, uid: string): Promise<void> {
  const check = await db.getFirstAsync<{ photo_path: string | null }>('SELECT photo_path FROM checks WHERE uid = ?', [uid]);
  await db.runAsync('DELETE FROM checks WHERE uid = ?', [uid]);
  await removePhotoIfUnused(db, check?.photo_path ?? null);
}
