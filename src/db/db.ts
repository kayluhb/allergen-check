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
];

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
