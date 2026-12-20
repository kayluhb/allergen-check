import { matchIngredients } from '../match';
import { presetTerms } from '../presets';

import { computeVerdict } from '../verdict';

const SEED_TERMS = presetTerms(['benzalkonium', 'propolis']);

const verdictFor = (text: string) => computeVerdict(text, matchIngredients(text, SEED_TERMS, { fragranceOn: true }), []);

// Real label / OCR / paste shapes from the final review. None may come back green.
test.each([
  ['ADBAC chain-length insert', 'Aqua, Glycerin, Alkyl (C12-16) Dimethyl Benzyl Ammonium Chloride', 'contains'],
  ['ADBAC fused form with chain length', 'Alkyl (C12-C16) dimethylbenzylammonium chloride, Water, Ethanol', 'contains'],
  ['EPA wipes wording', 'n-Alkyl (60% C14, 30% C16, 5% C12, 5% C18) dimethyl benzyl ammonium chlorides, Water, Ethanol', 'contains'],
  ['benzyl-first quat name', 'Benzyl-C12-16-alkyldimethyl ammonium chloride, Water, Ethanol', 'check'],
  ['multi-word term wrapped across lines', 'Water, Glycerin, Alkyl Dimethyl Benzyl\nAmmonium Chloride, Aloe', 'contains'],
  ['amber term wrapped across lines', 'Water, Glycerin, Cetylpyridinium\nChloride, Aloe', 'check'],
  ['Dutch compound', 'Water, Glycerin, Benzalkoniumchloride', 'contains'],
  ['German propolis compound', 'Wasser, Glycerin, Propolisextrakt', 'contains'],
  ['hyphen + space OCR break', 'Aqua, Glycerin, Benzalko- nium Chloride', 'contains'],
  ['soft hyphen from a web page', 'Aqua, Glycerin, Benzal\u00ADkonium Chloride', 'contains'],
  ['zero-width space', 'Aqua, Glycerin, Benzal\u200Bkonium Chloride', 'contains'],
  ['fullwidth characters', 'Aqua, Glycerin, Ｂｅｎｚａｌｋｏｎｉｕｍ Chloride', 'contains'],
  ['BAK abbreviation', 'Boric Acid, Sodium Borate, BAK 0.01%', 'contains'],
  ['BZK abbreviation', 'Water, Glycerin, BZK', 'contains'],
  ['truncated with trailing hyphen', 'Aqua, Glycerin, Cetyl Alcohol, Sodium Hydro-', 'unknown'],
  ['truncated with double dot', 'Aqua, Glycerin, Cetyl Alcohol, Sodium..', 'unknown'],
  ['truncated with and others', 'Aqua, Glycerin, Cetyl Alcohol, and others', 'unknown'],
])('%s', (_name, text, expected) => {
  expect(verdictFor(text)).toBe(expected);
});

test('wrapped-line hit is not reported twice when also found per ingredient', () => {
  const m = matchIngredients('Aqua, Benzalkonium Chloride, Glycerin', SEED_TERMS, { fragranceOn: true });
  expect(m.filter((x) => x.allergen === 'benzalkonium')).toHaveLength(1);
});

test('stems do not fire on unrelated ingredients', () => {
  const text = 'Aqua, Propylene Glycol, Propanediol, Benzyl Alcohol, Sodium Benzoate, Polyquaternium-10';
  expect(matchIngredients(text, SEED_TERMS, { fragranceOn: false })).toEqual([]);
});
