import { reviewIngredients, type GeminiConfig } from '../services/gemini';
import { matchIngredients } from './match';
import { normalizeForMatch } from './normalize';
import { allergenName } from './presets';
import type { AllergenTerm, CheckRecord, GeminiReview, Match, Source } from './types';
import { computeVerdict } from './verdict';

export type CheckInput = {
  source: Source;
  ingredientsText: string;
  barcode?: string | null;
  productName?: string | null;
  brand?: string | null;
  photoPath?: string | null;
};

export type CheckDeps = {
  terms: AllergenTerm[];
  fragranceOn: boolean;
  gemini: GeminiConfig | null;
  fetchFn?: typeof fetch;
  now?: () => Date;
};

/** Gemini can only add amber suggestions; it never alters the deterministic matches. */
async function geminiReview(text: string, matches: Match[], deps: CheckDeps): Promise<GeminiReview> {
  if (!deps.gemini) return { ran: false, suggestions: [], error: 'no-key' };
  const allergens = [...new Set(deps.terms.map((t) => allergenName(t.allergen)))];
  try {
    const suggestions = await reviewIngredients(text, allergens, deps.gemini, deps.fetchFn);
    const matched = new Set(matches.map((m) => normalizeForMatch(m.ingredient)));
    return { ran: true, suggestions: suggestions.filter((s) => !matched.has(normalizeForMatch(s.ingredient))) };
  } catch (e) {
    return { ran: false, suggestions: [], error: (e as Error).message };
  }
}

export async function runCheck(input: CheckInput, deps: CheckDeps): Promise<CheckRecord> {
  const text = input.ingredientsText;
  const matches = matchIngredients(text, deps.terms, { fragranceOn: deps.fragranceOn });
  const gemini: GeminiReview =
    normalizeForMatch(text) === ''
      ? { ran: false, suggestions: [], error: 'no ingredients to review' }
      : await geminiReview(text, matches, deps);

  return {
    createdAt: (deps.now ?? (() => new Date()))().toISOString(),
    source: input.source,
    barcode: input.barcode ?? null,
    productName: input.productName ?? null,
    brand: input.brand ?? null,
    ingredientsText: text,
    verdict: computeVerdict(text, matches, gemini.suggestions),
    matches,
    gemini,
    photoPath: input.photoPath ?? null,
  };
}
