import { matchIngredients } from '../match';
import { ocrBlocksToText, removeIngredient, trimToIngredients } from '../ocrText';
import { presetTerms } from '../presets';

const SEED_TERMS = presetTerms(['benzalkonium', 'propolis']);

test('joins wrapped lines within a block with spaces and blocks with newlines', () => {
  expect(ocrBlocksToText(['INGREDIENTS: Aqua, Glycerin,\nCetyl Alcohol, Parfum', 'Made in France'])).toBe(
    'INGREDIENTS: Aqua, Glycerin, Cetyl Alcohol, Parfum\nMade in France',
  );
});

test('a word hyphenated across OCR lines still matches', () => {
  const text = ocrBlocksToText(['Aqua, Glycerin, Benzalko-\nnium Chloride, Aloe']);
  expect(matchIngredients(text, SEED_TERMS, { fragranceOn: true })).toContainEqual(
    expect.objectContaining({ allergen: 'benzalkonium', level: 'definite' }),
  );
});

test('drops empty blocks and trims whitespace', () => {
  expect(ocrBlocksToText(['  ', ' Aqua ,  Mel \n', ''])).toBe('Aqua , Mel');
});

test('trims label copy before an ingredients heading', () => {
  expect(trimToIngredients('Gentle daily cream\nINGREDIENTS: Aqua, Glycerin')).toBe('Aqua, Glycerin');
  expect(trimToIngredients('Ingrédients : Aqua, Mel')).toBe('Aqua, Mel');
  expect(trimToIngredients('Ingredient: Aqua')).toBe('Aqua');
});

test('leaves text without a heading, or with nothing after it, untouched', () => {
  expect(trimToIngredients('Aqua, Glycerin')).toBe('Aqua, Glycerin');
  expect(trimToIngredients('Key ingredients for skin')).toBe('Key ingredients for skin');
  expect(trimToIngredients('Ingredients:')).toBe('Ingredients:');
});

test('removes one ingredient and rejoins the rest with commas', () => {
  const text = 'Aqua, Glycerin\nMade in France';
  expect(removeIngredient(text, 2)).toBe('Aqua, Glycerin');
  expect(removeIngredient(text, 0)).toBe('Glycerin, Made in France');
});
