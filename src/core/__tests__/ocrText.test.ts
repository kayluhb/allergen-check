import { matchIngredients } from '../match';
import { ocrBlocksToText } from '../ocrText';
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
