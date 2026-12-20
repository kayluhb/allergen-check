import { runCheck } from '../runCheck';
import { presetTerms } from '../presets';

const SEED_TERMS = presetTerms(['benzalkonium', 'propolis']);

const cfg = { apiKey: 'k', model: 'gemini-3.8-flash' };
const now = () => new Date('2026-12-19T12:00:00.000Z');
const benzText = 'Aqua, Glycerin, Benzalkonium Chloride';
const cleanText = 'Aqua, Mel, Glycerin';

function geminiFetch(suggestions: unknown[], status = 200) {
  const fn = jest.fn(async () => ({
    ok: status === 200,
    status,
    json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ suggestions }) }] } }] }),
    text: async () => 'err',
  }));
  return fn as unknown as typeof fetch & jest.Mock;
}

const base = { terms: SEED_TERMS, fragranceOn: true, now };

test('works without a key: deterministic result, no-key note', async () => {
  const r = await runCheck({ source: 'text', ingredientsText: benzText }, { ...base, gemini: null });
  expect(r.verdict).toBe('contains');
  expect(r.gemini).toEqual({ ran: false, suggestions: [], error: 'no-key' });
});

test('a Gemini 429 leaves matches and verdict untouched', async () => {
  const withoutGemini = await runCheck({ source: 'text', ingredientsText: benzText }, { ...base, gemini: null });
  const r = await runCheck({ source: 'text', ingredientsText: benzText }, { ...base, gemini: cfg, fetchFn: geminiFetch([], 429) });
  expect(r.verdict).toBe('contains');
  expect(r.matches).toEqual(withoutGemini.matches);
  expect(r.gemini.ran).toBe(false);
  expect(r.gemini.error).toMatch(/^Gemini:/);
});

test('a Gemini suggestion on clean text makes it a check', async () => {
  const s = { ingredient: 'Mel', allergen: 'propolis', reason: 'Honey can carry propolis.' };
  const r = await runCheck({ source: 'text', ingredientsText: cleanText }, { ...base, gemini: cfg, fetchFn: geminiFetch([s]) });
  expect(r.verdict).toBe('check');
  expect(r.gemini).toEqual({ ran: true, suggestions: [s] });
});

test('drops suggestions that duplicate an existing match', async () => {
  const dup = { ingredient: 'benzalkonium chloride', allergen: 'benzalkonium', reason: 'It is the allergen.' };
  const r = await runCheck({ source: 'text', ingredientsText: benzText }, { ...base, gemini: cfg, fetchFn: geminiFetch([dup]) });
  expect(r.gemini.suggestions).toEqual([]);
});

test('never calls Gemini for empty text', async () => {
  const fetchFn = geminiFetch([]);
  const r = await runCheck({ source: 'text', ingredientsText: '  ' }, { ...base, gemini: cfg, fetchFn });
  expect(fetchFn).not.toHaveBeenCalled();
  expect(r.verdict).toBe('unknown');
});

test('fills record fields from input and clock', async () => {
  const r = await runCheck(
    { source: 'barcode', ingredientsText: benzText, barcode: '0123', productName: 'P', brand: 'B' },
    { ...base, gemini: null },
  );
  expect(r).toMatchObject({ createdAt: '2026-12-19T12:00:00.000Z', source: 'barcode', barcode: '0123', productName: 'P', brand: 'B', photoPath: null });
  expect(r.id).toBeUndefined();
});
