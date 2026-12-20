import { normalizeForMatch, splitIngredients } from './normalize';
import type { Match, Suggestion, Verdict } from './types';

const MIN_INGREDIENTS = 3;
const TRUNCATED_ENDING = /(\.\.|…|\betc\.?|-|\band others)$/i;

/** Text we can't trust to be the whole list: empty, very short, or visibly cut off. */
export function looksIncomplete(text: string): boolean {
  if (normalizeForMatch(text) === '') return true;
  if (splitIngredients(text).length < MIN_INGREDIENTS) return true;
  return TRUNCATED_ENDING.test(text.trim());
}

export function computeVerdict(text: string, matches: Match[], suggestions: Suggestion[]): Verdict {
  if (matches.some((m) => m.level === 'definite')) return 'contains';
  if (looksIncomplete(text)) return 'unknown';
  if (matches.length > 0 || suggestions.length > 0) return 'check';
  return 'clear';
}
