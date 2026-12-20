const INVISIBLE = /[\u00AD\u200B-\u200D\u2060\uFEFF]/g;
const HYPHEN_LINE_BREAK = /-\s*\n\s*/g;
const HYPHEN_SPACE_BREAK = /(\p{L})-[ \t]+(?=\p{L})/gu;
const COMBINING_MARKS = /[\u0300-\u036f]/g;
const NON_ALNUM_RUN = /[^a-z0-9]+/g;
const INGREDIENT_SEPARATORS = /[,;\n•·|]/;

/** Undo copy/OCR damage that splits words: invisible characters and hyphenated breaks. */
const repairWordBreaks = (s: string) =>
  s.replace(INVISIBLE, '').replace(HYPHEN_LINE_BREAK, '').replace(HYPHEN_SPACE_BREAK, '$1');

/** Lowercase, accent-free, alphanumeric words separated by single spaces. */
export function normalizeForMatch(s: string): string {
  return repairWordBreaks(s)
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(NON_ALNUM_RUN, ' ')
    .trim();
}

export function splitIngredients(text: string): string[] {
  return repairWordBreaks(text)
    .split(INGREDIENT_SEPARATORS)
    .map((piece) => piece.trim())
    .filter(Boolean);
}
