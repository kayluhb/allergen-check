import { matchIngredients } from '../match';
import type { AllergenTerm } from '../types';

const t = (
  allergen: string,
  term: string,
  level: AllergenTerm['level'] = 'definite',
  requiresFragranceToggle = false,
): AllergenTerm => ({ allergen, term, level, requiresFragranceToggle });

const on = { fragranceOn: true };

test('matches a definite term case-insensitively', () => {
  const m = matchIngredients('Aqua, BENZALKONIUM CHLORIDE, Glycerin', [t('benzalkonium', 'benzalkonium chloride')], on);
  expect(m).toEqual([
    { allergen: 'benzalkonium', term: 'benzalkonium chloride', level: 'definite', ingredient: 'BENZALKONIUM CHLORIDE' },
  ]);
});

test('does not match an abbreviation inside a word', () => {
  expect(matchIngredients('Bacillus Ferment, Aqua', [t('benzalkonium', 'bac')], on)).toEqual([]);
});

test('matches an abbreviation as a standalone token', () => {
  expect(matchIngredients('Aqua, BAC (preservative)', [t('benzalkonium', 'bac')], on)).toHaveLength(1);
});

test('rejoins OCR hyphenated line breaks', () => {
  const m = matchIngredients('Aqua, Benzalko-\nnium Chloride', [t('benzalkonium', 'benzalkonium chloride')], on);
  expect(m).toHaveLength(1);
  expect(m[0].level).toBe('definite');
});

test('strips accents', () => {
  expect(matchIngredients('Extracto de Propóleo', [t('propolis', 'propoleo')], on)).toHaveLength(1);
});

test('one match per ingredient and allergen, preferring definite and longer', () => {
  const terms = [
    t('benzalkonium', 'benzalkonium'),
    t('benzalkonium', 'benzalkonium chloride'),
    t('benzalkonium', 'chloride', 'check'),
  ];
  const m = matchIngredients('Benzalkonium Chloride', terms, on);
  expect(m).toHaveLength(1);
  expect(m[0].term).toBe('benzalkonium chloride');
  expect(m[0].level).toBe('definite');
});

test('skips fragrance-toggle terms when off', () => {
  const terms = [t('propolis', 'parfum', 'check', true)];
  expect(matchIngredients('Aqua, Parfum', terms, { fragranceOn: false })).toEqual([]);
  expect(matchIngredients('Aqua, Parfum', terms, { fragranceOn: true })).toHaveLength(1);
});

test('matches inside a may-contain section', () => {
  const m = matchIngredients('Aqua. May contain: Propolis Extract', [t('propolis', 'propolis extract')], on);
  expect(m).toHaveLength(1);
  expect(m[0]).toMatchObject({ allergen: 'propolis', level: 'definite' });
});
