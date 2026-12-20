import { matchIngredients } from '../match';
import { ALLERGEN_PRESETS, presetTerms } from '../presets';

const SEED_TERMS = presetTerms(['benzalkonium', 'propolis']);

const run = (text: string, fragranceOn = true) => matchIngredients(text, SEED_TERMS, { fragranceOn });

test('flags benzalkonium as definite and does not flag fragrance under propolis', () => {
  const m = run('Water, Glycerin, Benzalkonium Chloride, Fragrance');
  expect(m).toContainEqual(expect.objectContaining({ allergen: 'benzalkonium', level: 'definite', ingredient: 'Benzalkonium Chloride' }));
  expect(m.some((x) => x.allergen === 'propolis')).toBe(false);
});

test('a fragrance ingredient is reported once, under fragrance only', () => {
  const m = matchIngredients('Aqua, Glycerin, Parfum, Linalool', presetTerms(['propolis', 'fragrance']), { fragranceOn: true });
  expect(m.map((x) => [x.allergen, x.term, x.level])).toEqual([
    ['fragrance', 'parfum', 'definite'],
    ['fragrance', 'linalool', 'check'],
  ]);
});

test('conditioner quats are benzalkonium checks, not definite', () => {
  const m = run('Aqua, Cetrimonium Chloride, Behentrimonium Methosulfate, Guar Hydroxypropyltrimonium Chloride');
  expect(m.filter((x) => x.allergen === 'benzalkonium' && x.level === 'check')).toHaveLength(3);
  expect(m.some((x) => x.level === 'definite')).toBe(false);
});

test('propolis extract is definite, beeswax is a check', () => {
  const m = run('Cera Alba, Propolis Extract, Mel');
  expect(m).toContainEqual(expect.objectContaining({ ingredient: 'Propolis Extract', level: 'definite', allergen: 'propolis' }));
  expect(m).toContainEqual(expect.objectContaining({ ingredient: 'Cera Alba', level: 'check', allergen: 'propolis' }));
});

test('French benzalkonium name is definite', () => {
  expect(run('Eau, Chlorure de Benzalkonium')).toContainEqual(
    expect.objectContaining({ allergen: 'benzalkonium', level: 'definite' }),
  );
});

test('no false hits on bacillus or benzoate', () => {
  expect(run('Aqua, Bacillus Ferment, Sodium Benzoate')).toEqual([]);
});

test('fragrance cross-reactors are skipped when the switch is off; fragrance itself is not', () => {
  const terms = presetTerms(['fragrance']);
  expect(matchIngredients('Water, Parfum, Linalool', terms, { fragranceOn: false }).map((x) => x.term)).toEqual(['parfum']);
  expect(matchIngredients('Water, Linalool', terms, { fragranceOn: true })).toHaveLength(1);
});

test('every preset term matches itself', () => {
  for (const term of presetTerms(ALLERGEN_PRESETS.map((p) => p.id))) {
    expect({ term: term.term, n: matchIngredients(term.term, [term], { fragranceOn: true }).length }).toEqual({ term: term.term, n: 1 });
  }
});

test('preset ids are unique and every preset has a definite term', () => {
  const ids = ALLERGEN_PRESETS.map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const p of ALLERGEN_PRESETS) expect(p.terms.some((t) => t.level === 'definite')).toBe(true);
});

test('presetTerms tags each term with its preset id', () => {
  const terms = presetTerms(['lanolin']);
  expect(terms.length).toBeGreaterThan(0);
  expect(terms.every((t) => t.allergen === 'lanolin')).toBe(true);
});

test.each([
  ['isothiazolinones', 'Aqua, Methylchloroisothiazolinone, Methylisothiazolinone', 'definite'],
  ['formaldehyde', 'Aqua, Glycerin, Quaternium-15', 'check'],
  ['formaldehyde', 'Aqua, DMDM Hydantoin, Glycerin', 'check'],
  ['cocamidopropyl-betaine', 'Aqua, Cocamidopropyl Betaine, Glycerin', 'definite'],
  ['lanolin', 'Lanolin Alcohol, Petrolatum, Paraffin', 'definite'],
  ['fragrance', 'Aqua, Parfum, Linalool', 'definite'],
  ['fragrance', 'Aqua, Glycerin, Linalool', 'check'],
  ['ppd', 'Aqua, p-Phenylenediamine, Resorcinol', 'definite'],
  ['tocopherol', 'Aqua, Tocopheryl Acetate, Glycerin', 'definite'],
])('%s preset: %s', (id, text, level) => {
  const m = matchIngredients(text, presetTerms([id]), { fragranceOn: true });
  expect(m.some((x) => x.level === level)).toBe(true);
});
