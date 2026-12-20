import { barcodeCandidates } from '../core/barcode';
import { getDb, notifyLocalChange, now } from './db';

export type CachedProduct = {
  barcode: string;
  productName: string | null;
  brand: string | null;
  ingredientsText: string;
  source: 'obf' | 'photo';
};

type ProductRow = {
  barcode: string;
  product_name: string | null;
  brand: string | null;
  ingredients_text: string;
  source: CachedProduct['source'];
  updated_at: string;
};

export async function getCachedProduct(barcode: string): Promise<(CachedProduct & { updatedAt: string }) | null> {
  const db = await getDb();
  const candidates = barcodeCandidates(barcode);
  const placeholders = candidates.map(() => '?').join(', ');
  const r = await db.getFirstAsync<ProductRow>(`SELECT * FROM products_cache WHERE barcode IN (${placeholders})`, candidates);
  if (!r) return null;
  return {
    barcode: r.barcode,
    productName: r.product_name,
    brand: r.brand,
    ingredientsText: r.ingredients_text,
    source: r.source,
    updatedAt: r.updated_at,
  };
}

/** Updates a cached product's name and brand so later scans of the barcode show them. No-op if it isn't cached. */
export async function renameCachedProduct(barcode: string, productName: string | null, brand: string | null): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE products_cache SET product_name = ?, brand = ?, updated_at = ?, dirty = 1 WHERE barcode = ?', [
    productName,
    brand,
    now(),
    barcode,
  ]);
  notifyLocalChange();
}

export async function cacheProduct(p: CachedProduct): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO products_cache (barcode, product_name, brand, ingredients_text, source, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [p.barcode, p.productName, p.brand, p.ingredientsText, p.source, now()],
  );
  notifyLocalChange();
}
