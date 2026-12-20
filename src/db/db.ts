import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

const DB_NAME = 'allergen-check.db';

/** Each entry migrates from user_version = index to index + 1. */
const MIGRATIONS = [
  `
  CREATE TABLE checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    source TEXT NOT NULL,
    barcode TEXT,
    product_name TEXT,
    brand TEXT,
    ingredients_text TEXT NOT NULL,
    verdict TEXT NOT NULL,
    matches_json TEXT NOT NULL,
    gemini_json TEXT NOT NULL,
    photo_path TEXT
  );
  CREATE INDEX checks_created_at ON checks (created_at DESC);
  CREATE TABLE products_cache (
    barcode TEXT PRIMARY KEY,
    product_name TEXT,
    brand TEXT,
    ingredients_text TEXT NOT NULL,
    source TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE allergen_terms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    allergen TEXT NOT NULL,
    term TEXT NOT NULL,
    level TEXT NOT NULL,
    requires_fragrance_toggle INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `,
  `
  ALTER TABLE checks ADD COLUMN uid TEXT;
  ALTER TABLE checks ADD COLUMN updated_at TEXT;
  ALTER TABLE checks ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
  UPDATE checks SET uid = lower(hex(randomblob(16))), updated_at = created_at;
  CREATE UNIQUE INDEX checks_uid ON checks (uid);
  ALTER TABLE allergen_terms ADD COLUMN uid TEXT;
  ALTER TABLE allergen_terms ADD COLUMN updated_at TEXT;
  ALTER TABLE allergen_terms ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
  UPDATE allergen_terms SET uid = lower(hex(randomblob(16))), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
  CREATE UNIQUE INDEX allergen_terms_uid ON allergen_terms (uid);
  ALTER TABLE products_cache ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE settings ADD COLUMN updated_at TEXT;
  ALTER TABLE settings ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
  UPDATE settings SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
  CREATE TABLE sync_deletes (tbl TEXT NOT NULL, uid TEXT NOT NULL, PRIMARY KEY (tbl, uid));
  CREATE TABLE sync_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `,
  `
  CREATE INDEX checks_barcode ON checks (barcode);
  `,
];

/** SQL expression for a new row's sync id. */
export const NEW_UID = 'lower(hex(randomblob(16)))';

export const now = () => new Date().toISOString();

type Listener = () => void;
const localListeners = new Set<Listener>();
const remoteListeners = new Set<Listener>();

const subscribe = (set: Set<Listener>) => (fn: Listener) => {
  set.add(fn);
  return () => {
    set.delete(fn);
  };
};

/** Fires after any local write that sync should upload. */
export const onLocalChange = subscribe(localListeners);
export const notifyLocalChange = () => localListeners.forEach((fn) => fn());

/** Fires after sync applies changes made elsewhere, so open screens can reload. */
export const onRemoteChange = subscribe(remoteListeners);
export const notifyRemoteChange = () => remoteListeners.forEach((fn) => fn());

async function migrate(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  for (let version = row?.user_version ?? 0; version < MIGRATIONS.length; version++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[version]);
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

let dbPromise: Promise<SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLiteDatabase> {
  dbPromise ??= (async () => {
    const db = await openDatabaseAsync(DB_NAME);
    await migrate(db);
    return db;
  })();
  return dbPromise;
}
