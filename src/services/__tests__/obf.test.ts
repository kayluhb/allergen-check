import { lookupBarcode, searchProductSuggestions } from '../obf';

type Routes = Record<string, unknown>;

/**
 * A fake fetch that answers by `host:code` (or just `code` for any host) on product URLs,
 * and by `search:host` on search URLs; unknown routes get 404.
 */
function fakeFetch(routes: Routes) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const host = new URL(url).host;
    if (url.includes('/cgi/search.pl')) {
      const body = routes[`search:${host}`] ?? routes.search;
      if (!body) return { ok: false, status: 404, json: async () => ({}) } as Response;
      return { ok: true, status: 200, json: async () => body } as Response;
    }
    const code = /\/product\/([^.]+)\.json/.exec(url)![1];
    const body = routes[`${host}:${code}`] ?? routes[code];
    if (!body) return { ok: false, status: 404, json: async () => ({ status: 0, status_verbose: 'product not found' }) } as Response;
    return { ok: true, status: 200, json: async () => body } as Response;
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const signal = {
  status: 1,
  product: {
    code: '8710522417379',
    product_name: 'Signal Integral 8',
    brands: 'Signal, Integral 8',
    ingredients_text: 'Aqua, Sorbitol (fr)',
    ingredients_text_en: 'Aqua, Sorbitol, Hydrated Silica',
  },
};

test('returns fields, English ingredients first, plus differing main-language text, first brand', async () => {
  const { fn } = fakeFetch({ '8710522417379': signal });
  expect(await lookupBarcode('8710522417379', fn)).toEqual({
    found: true,
    barcode: '8710522417379',
    productName: 'Signal Integral 8',
    brand: 'Signal',
    ingredientsText: 'Aqua, Sorbitol, Hydrated Silica\nAqua, Sorbitol (fr)',
  });
});

test('identical English and main text is not duplicated', async () => {
  const same = { status: 1, product: { ingredients_text: 'Aqua, Glycerin', ingredients_text_en: 'Aqua, Glycerin' } };
  const { fn } = fakeFetch({ '333': same });
  expect(await lookupBarcode('333', fn)).toMatchObject({ ingredientsText: 'Aqua, Glycerin' });
});

test('expands an 8-digit UPC-E to UPC-A', async () => {
  const { fn, calls } = fakeFetch({ '042100005264': signal });
  expect(await lookupBarcode('04252614', fn)).toMatchObject({ found: true, barcode: '042100005264' });
  expect(calls.map((c) => /product\/(\d+)/.exec(c.url)![1])).toEqual(['04252614', '042100005264']);
});

test('retries a 12-digit UPC as zero-padded EAN-13', async () => {
  const { fn, calls } = fakeFetch({ '0123456789012': signal });
  const r = await lookupBarcode('123456789012', fn);
  expect(r).toMatchObject({ found: true, barcode: '0123456789012' });
  expect(calls).toHaveLength(2);
});

test('falls back to Open Food Facts when Open Beauty Facts has no match', async () => {
  const { fn } = fakeFetch({ 'world.openfoodfacts.org:8710522417379': signal });
  expect(await lookupBarcode('8710522417379', fn)).toMatchObject({ found: true, productName: 'Signal Integral 8' });
});

test('prefers a fallback database with ingredients over an OBF hit without ingredients', async () => {
  const { fn } = fakeFetch({
    'world.openbeautyfacts.org:8710522417379': { status: 1, product: { product_name: 'Partial Name' } },
    'world.openproductsfacts.org:8710522417379': signal,
  });
  expect(await lookupBarcode('8710522417379', fn)).toMatchObject({
    found: true,
    productName: 'Signal Integral 8',
    ingredientsText: 'Aqua, Sorbitol, Hydrated Silica\nAqua, Sorbitol (fr)',
  });
});

test('not found anywhere', async () => {
  const { fn } = fakeFetch({});
  expect(await lookupBarcode('123456789012', fn)).toEqual({ found: false });
});

test('found without ingredients gives empty text', async () => {
  const { fn } = fakeFetch({ '111': { status: 1, product: { product_name: 'X' } } });
  expect(await lookupBarcode('111', fn)).toMatchObject({ found: true, ingredientsText: '', brand: null });
});

test('falls back to ingredients_text when English is missing', async () => {
  const { fn } = fakeFetch({ '222': { status: 1, product: { ingredients_text: 'Eau, Glycérine' } } });
  expect(await lookupBarcode('222', fn)).toMatchObject({ ingredientsText: 'Eau, Glycérine' });
});

test('sends the generic User-Agent and asks only for needed fields', async () => {
  const { fn, calls } = fakeFetch({ '8710522417379': signal });
  await lookupBarcode('8710522417379', fn);
  expect(calls[0].url).toBe(
    'https://world.openbeautyfacts.org/api/v2/product/8710522417379.json?fields=code,product_name,brands,ingredients_text,ingredients_text_en',
  );
  expect((calls[0].init?.headers as Record<string, string>)['User-Agent']).toBe('AllergenCheck/1.0 (personal app)');
});

test('network failure across all databases rejects with OBF prefix', async () => {
  const fn = (async () => {
    throw new TypeError('Network request failed');
  }) as unknown as typeof fetch;
  await expect(lookupBarcode('111', fn)).rejects.toThrow(/^OBF:/);
});

test('a 404 not-found response is not an error', async () => {
  const { fn } = fakeFetch({});
  await expect(lookupBarcode('3600523307524', fn)).resolves.toEqual({ found: false });
});

test('non-2xx across all databases rejects with OBF prefix', async () => {
  const fn = (async () => ({ ok: false, status: 503, json: async () => ({}) }) as Response) as unknown as typeof fetch;
  await expect(lookupBarcode('111', fn)).rejects.toThrow(/^OBF:/);
});

test('searchProductSuggestions merges OBF and OFF, filters missing ingredients, and deduplicates', async () => {
  const { fn } = fakeFetch({
    'search:world.openbeautyfacts.org': {
      products: [
        { code: '100', product_name: 'CeraVe Cream', brands: 'CeraVe', quantity: '16 oz', ingredients_text_en: 'Aqua, Glycerin' },
        { code: '101', product_name: 'No Ingredients', brands: 'CeraVe', ingredients_text: '' },
      ],
    },
    'search:world.openfoodfacts.org': {
      products: [
        { code: '100', product_name: 'CeraVe Cream', brands: 'CeraVe', quantity: '16 oz', ingredients_text_en: 'Aqua, Glycerin' },
        { code: '200', product_name: 'CeraVe Lotion', brands: 'CeraVe', quantity: '12 oz', ingredients_text: 'Aqua, Ceramide NP' },
      ],
    },
  });

  const results = await searchProductSuggestions('CeraVe', fn);
  expect(results).toEqual([
    { barcode: '100', productName: 'CeraVe Cream', brand: 'CeraVe', quantity: '16 oz', ingredientsText: 'Aqua, Glycerin', source: 'obf' },
    { barcode: '200', productName: 'CeraVe Lotion', brand: 'CeraVe', quantity: '12 oz', ingredientsText: 'Aqua, Ceramide NP', source: 'off' },
  ]);
});
