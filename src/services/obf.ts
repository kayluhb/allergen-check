import { barcodeCandidates } from '../core/barcode';
import { fetchWithTimeout } from './http';

const DATABASES = [
  { id: 'obf', origin: 'https://world.openbeautyfacts.org' },
  { id: 'off', origin: 'https://world.openfoodfacts.org' },
  { id: 'opf', origin: 'https://world.openproductsfacts.org' },
] as const;

export type OpenFactsDb = (typeof DATABASES)[number]['id'];

const FIELDS = 'code,product_name,brands,ingredients_text,ingredients_text_en';
const SEARCH_FIELDS = `${FIELDS},quantity`;
const USER_AGENT = 'AllergenCheck/1.0 (personal app)';
const HTTP_NOT_FOUND = 404;
const MAX_SUGGESTIONS = 5;

export type ObfResult =
  | { found: false }
  | { found: true; barcode: string; productName: string | null; brand: string | null; ingredientsText: string };

export type ProductSuggestion = {
  barcode: string;
  productName: string;
  brand: string | null;
  quantity: string | null;
  ingredientsText: string;
  source: OpenFactsDb;
};

type ObfProduct = {
  code?: string;
  product_name?: string;
  brands?: string;
  quantity?: string;
  ingredients_text?: string;
  ingredients_text_en?: string;
};

const firstNonEmpty = (...values: (string | undefined)[]) => values.map((v) => v?.trim()).find(Boolean) ?? null;

/** English text first; the main-language text too when it differs, since either can be partial or stale. */
function ingredientsOf(product: ObfProduct): string {
  const texts = [product.ingredients_text_en, product.ingredients_text].map((t) => t?.trim()).filter(Boolean) as string[];
  return [...new Set(texts)].join('\n');
}

async function fetchProduct(origin: string, code: string, fetchFn: typeof fetch): Promise<ObfProduct | null> {
  let res: Response;
  try {
    res = await fetchWithTimeout(fetchFn, `${origin}/api/v2/product/${code}.json?fields=${FIELDS}`, {
      headers: { 'User-Agent': USER_AGENT },
    });
  } catch (e) {
    throw new Error(`OBF: ${(e as Error).message}`);
  }
  if (res.status === HTTP_NOT_FOUND) return null;
  if (!res.ok) throw new Error(`OBF: HTTP ${res.status}`);
  const body = (await res.json()) as { status?: number; product?: ObfProduct };
  return body.status === 1 && body.product ? body.product : null;
}

function toFound(barcode: string, product: ObfProduct): Extract<ObfResult, { found: true }> {
  return {
    found: true,
    barcode,
    productName: firstNonEmpty(product.product_name),
    brand: firstNonEmpty(product.brands?.split(',')[0]),
    ingredientsText: ingredientsOf(product),
  };
}

/**
 * Looks up a barcode across Open Beauty Facts, Open Food Facts, and Open Products Facts.
 * Returns immediately on the first match with ingredients; keeps checking if a database only has a name/brand.
 */
export async function lookupBarcode(code: string, fetchFn: typeof fetch = fetch): Promise<ObfResult> {
  const candidates = barcodeCandidates(code);
  let bestPartial: Extract<ObfResult, { found: true }> | null = null;
  let lastError: Error | null = null;
  let anySucceeded = false;

  for (const db of DATABASES) {
    for (const barcode of candidates) {
      let product: ObfProduct | null;
      try {
        product = await fetchProduct(db.origin, barcode, fetchFn);
        anySucceeded = true;
      } catch (e) {
        lastError = e as Error;
        break;
      }
      if (!product) continue;
      const result = toFound(barcode, product);
      if (result.ingredientsText) return result;
      if (!bestPartial) bestPartial = result;
    }
  }

  if (bestPartial) return bestPartial;
  if (!anySucceeded && lastError) throw lastError;
  return { found: false };
}

async function searchDatabase(
  db: (typeof DATABASES)[number],
  query: string,
  fetchFn: typeof fetch,
): Promise<ProductSuggestion[]> {
  const url =
    `${db.origin}/cgi/search.pl?search_terms=${encodeURIComponent(query)}` +
    `&search_simple=1&action=process&json=1&page_size=8&fields=${SEARCH_FIELDS}`;
  const res = await fetchWithTimeout(fetchFn, url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) return [];
  const body = (await res.json()) as { products?: ObfProduct[] };
  const suggestions: ProductSuggestion[] = [];
  for (const p of body.products ?? []) {
    const productName = firstNonEmpty(p.product_name);
    const ingredientsText = ingredientsOf(p);
    const barcode = firstNonEmpty(p.code);
    if (!productName || !ingredientsText || !barcode) continue;
    suggestions.push({
      barcode,
      productName,
      brand: firstNonEmpty(p.brands?.split(',')[0]),
      quantity: firstNonEmpty(p.quantity),
      ingredientsText,
      source: db.id,
    });
  }
  return suggestions;
}

/**
 * Searches Open Beauty Facts and Open Food Facts by product name/brand for similar listings that have ingredients.
 */
export async function searchProductSuggestions(query: string, fetchFn: typeof fetch = fetch): Promise<ProductSuggestion[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const settled = await Promise.allSettled(
    DATABASES.slice(0, 2).map((db) => searchDatabase(db, trimmed, fetchFn)),
  );
  const seenBarcodes = new Set<string>();
  const seenLabels = new Set<string>();
  const results: ProductSuggestion[] = [];

  for (const entry of settled) {
    if (entry.status !== 'fulfilled') continue;
    for (const item of entry.value) {
      const labelKey = `${item.brand ?? ''}|${item.productName}|${item.quantity ?? ''}`.toLowerCase();
      if (seenBarcodes.has(item.barcode) || seenLabels.has(labelKey)) continue;
      seenBarcodes.add(item.barcode);
      seenLabels.add(labelKey);
      results.push(item);
      if (results.length >= MAX_SUGGESTIONS) return results;
    }
  }
  return results;
}
