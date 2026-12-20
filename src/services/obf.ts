import { expandUpcE } from '../core/barcode';
import { fetchWithTimeout } from './http';

const BASE_URL = 'https://world.openbeautyfacts.org/api/v2/product';
const FIELDS = 'code,product_name,brands,ingredients_text,ingredients_text_en';
const USER_AGENT = 'AllergenCheck/1.0 (personal app)';
const UPC_A_LENGTH = 12;

export type ObfResult =
  | { found: false }
  | { found: true; barcode: string; productName: string | null; brand: string | null; ingredientsText: string };

type ObfProduct = {
  product_name?: string;
  brands?: string;
  ingredients_text?: string;
  ingredients_text_en?: string;
};

const HTTP_NOT_FOUND = 404;

const firstNonEmpty = (...values: (string | undefined)[]) => values.map((v) => v?.trim()).find(Boolean) ?? null;

/** English text first; the main-language text too when it differs, since either can be partial or stale. */
function ingredientsOf(product: ObfProduct): string {
  const texts = [product.ingredients_text_en, product.ingredients_text].map((t) => t?.trim()).filter(Boolean) as string[];
  return [...new Set(texts)].join('\n');
}

/** As scanned; UPC-E expanded to UPC-A; UPC-A padded to the EAN-13 OBF may store. */
function candidatesFor(code: string): string[] {
  const upcA = expandUpcE(code) ?? (code.length === UPC_A_LENGTH ? code : null);
  const candidates = [code, upcA, upcA && `0${upcA}`].filter((c): c is string => Boolean(c));
  return [...new Set(candidates)];
}

async function fetchProduct(code: string, fetchFn: typeof fetch): Promise<ObfProduct | null> {
  let res: Response;
  try {
    res = await fetchWithTimeout(fetchFn, `${BASE_URL}/${code}.json?fields=${FIELDS}`, { headers: { 'User-Agent': USER_AGENT } });
  } catch (e) {
    throw new Error(`OBF: ${(e as Error).message}`);
  }
  if (res.status === HTTP_NOT_FOUND) return null;
  if (!res.ok) throw new Error(`OBF: HTTP ${res.status}`);
  const body = (await res.json()) as { status?: number; product?: ObfProduct };
  return body.status === 1 && body.product ? body.product : null;
}

export async function lookupBarcode(code: string, fetchFn: typeof fetch = fetch): Promise<ObfResult> {
  for (const barcode of candidatesFor(code)) {
    const product = await fetchProduct(barcode, fetchFn);
    if (!product) continue;
    return {
      found: true,
      barcode,
      productName: firstNonEmpty(product.product_name),
      brand: firstNonEmpty(product.brands?.split(',')[0]),
      ingredientsText: ingredientsOf(product),
    };
  }
  return { found: false };
}
