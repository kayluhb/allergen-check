import { splitIngredients } from './normalize';

const INGREDIENTS_HEADING = /\b(?:ingredients?|ingr[ée]dients?|inci)\s*[:：]\s*/i;

/** On-device OCR returns one string per text block, with line breaks where the label wrapped. */
export function ocrBlocksToText(blocks: string[]): string {
  return blocks
    .map((block) => block.split('\n').map((line) => line.trim()).filter(Boolean).join(' '))
    .map((block) => block.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** Drops label copy before an "Ingredients:" heading, and the heading itself. Leaves text without a heading untouched. */
export function trimToIngredients(text: string): string {
  const heading = INGREDIENTS_HEADING.exec(text);
  if (!heading) return text;
  const rest = text.slice(heading.index + heading[0].length).trim();
  return rest || text;
}

/** Removes the ingredient at `index` (as split by `splitIngredients`) and rejoins the rest with commas. */
export function removeIngredient(text: string, index: number): string {
  return splitIngredients(text)
    .filter((_, i) => i !== index)
    .join(', ');
}
