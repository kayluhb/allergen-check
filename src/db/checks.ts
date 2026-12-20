import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { CheckRecord } from '../core/types';
import { getDb, NEW_UID, notifyLocalChange, now } from './db';

export type CheckRow = {
  id: number;
  created_at: string;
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

export async function saveCheck(r: CheckRecord): Promise<number> {
  const db = await getDb();
  const result = await db.runAsync(
    `INSERT INTO checks (created_at, source, barcode, product_name, brand, ingredients_text, verdict, matches_json, gemini_json, photo_path, uid, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${NEW_UID}, ?)`,
    [
      r.createdAt,
      r.source,
      r.barcode,
      r.productName,
      r.brand,
      r.ingredientsText,
      r.verdict,
      JSON.stringify(r.matches),
      JSON.stringify(r.gemini),
      r.photoPath,
      now(),
    ],
  );
  notifyLocalChange();
  return result.lastInsertRowId;
}

export async function getCheck(id: number): Promise<CheckRecord | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<CheckRow>('SELECT * FROM checks WHERE id = ?', [id]);
  return row ? fromRow(row) : null;
}

/** Updates the product name and brand on the check and every other check of the same barcode. */
export async function renameCheck(id: number, productName: string | null, brand: string | null): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE checks SET product_name = ?, brand = ?, updated_at = ?, dirty = 1 WHERE id = ? OR barcode = (SELECT barcode FROM checks WHERE id = ?)',
    [productName, brand, now(), id, id],
  );
  notifyLocalChange();
}

export async function listChecks(opts: { query?: string; limit?: number } = {}): Promise<CheckRecord[]> {
  const db = await getDb();
  const limit = opts.limit ?? 500;
  const query = opts.query?.trim();
  const rows = query
    ? await db.getAllAsync<CheckRow>(
        'SELECT * FROM checks WHERE product_name LIKE ? OR brand LIKE ? ORDER BY created_at DESC, id DESC LIMIT ?',
        [`%${query}%`, `%${query}%`, limit],
      )
    : await db.getAllAsync<CheckRow>('SELECT * FROM checks ORDER BY created_at DESC, id DESC LIMIT ?', [limit]);
  return rows.map(fromRow);
}

/** Deletes the check and its label photo, and queues the delete for sync. */
export async function deleteCheck(id: number): Promise<void> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ uid: string }>('SELECT uid FROM checks WHERE id = ?', [id]);
  if (!row) return;
  await db.runAsync("INSERT OR IGNORE INTO sync_deletes (tbl, uid) VALUES ('checks', ?)", [row.uid]);
  await deleteCheckByUid(db, row.uid);
  notifyLocalChange();
}

/** Deletes one check. A label photo shared by a re-check stays until its last check is gone. */
export async function deleteCheckByUid(db: SQLiteDatabase, uid: string): Promise<void> {
  const check = await db.getFirstAsync<{ photo_path: string | null }>('SELECT photo_path FROM checks WHERE uid = ?', [uid]);
  await db.runAsync('DELETE FROM checks WHERE uid = ?', [uid]);
  if (!check?.photo_path) return;
  const stillUsed = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM checks WHERE photo_path = ?', [check.photo_path]);
  if ((stillUsed?.n ?? 0) > 0) return;
  const photo = new File(check.photo_path);
  if (photo.exists) photo.delete();
}
