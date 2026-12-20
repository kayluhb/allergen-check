import { normalizeForMatch, splitIngredients } from './normalize';
import type { AllergenTerm, Match } from './types';

/** A term ending in `*` is a stem: it matches anywhere, including inside longer words ("propol*" → "Propolisextrakt"). */
const STEM_SUFFIX = '*';

type Needle = { term: AllergenTerm; text: string; isStem: boolean };

const padded = (s: string) => ` ${normalizeForMatch(s)} `;

function toNeedle(term: AllergenTerm): Needle {
  const isStem = term.term.trim().endsWith(STEM_SUFFIX);
  const core = normalizeForMatch(isStem ? term.term.trim().slice(0, -1) : term.term);
  return { term, text: isStem ? core : ` ${core} `, isStem };
}

const found = (haystack: string, needle: Needle) => haystack.indexOf(needle.text);

/** True when `candidate` should replace `current` as the match for one ingredient + allergen. */
const isBetter = (candidate: Match, current: Match) => {
  if (candidate.level !== current.level) return candidate.level === 'definite';
  return candidate.term.length > current.term.length;
};

/** The words of `haystack` that a hit at [start, start + length) touches. */
function excerpt(haystack: string, start: number, length: number) {
  const from = haystack.lastIndexOf(' ', start) + 1;
  const end = haystack.indexOf(' ', start + length);
  return haystack.slice(from, end === -1 ? undefined : end).trim();
}

function matchPerIngredient(text: string, needles: Needle[]): Match[] {
  const matches: Match[] = [];
  for (const ingredient of splitIngredients(text)) {
    const haystack = padded(ingredient);
    const bestByAllergen = new Map<string, Match>();
    for (const needle of needles) {
      if (found(haystack, needle) === -1) continue;
      const { allergen, term, level } = needle.term;
      const candidate: Match = { allergen, term, level, ingredient };
      const current = bestByAllergen.get(allergen);
      if (!current || isBetter(candidate, current)) bestByAllergen.set(allergen, candidate);
    }
    matches.push(...bestByAllergen.values());
  }
  return matches;
}

/**
 * Catches terms split across ingredient separators (line-wrapped labels, commas inside parentheses).
 * Only reports hits no per-ingredient match already covers; a cross-ingredient false alarm is acceptable.
 */
function matchWholeText(text: string, needles: Needle[], existing: Match[]): Match[] {
  const haystack = padded(text);
  const covered = existing.map((m) => padded(m.ingredient));
  const hits = needles
    .map((needle) => ({ needle, at: found(haystack, needle) }))
    .filter(({ needle, at }) => at !== -1 && !covered.some((c) => found(c, needle) !== -1));

  const isInsideAnother = (hit: (typeof hits)[number]) =>
    hits.some(
      (other) =>
        other !== hit &&
        other.needle.term.allergen === hit.needle.term.allergen &&
        other.needle.text.length > hit.needle.text.length &&
        other.needle.text.includes(hit.needle.text.trim()),
    );

  return hits
    .filter((hit) => !isInsideAnother(hit))
    .map(({ needle, at }) => ({
      allergen: needle.term.allergen,
      term: needle.term.term,
      level: needle.term.level,
      ingredient: excerpt(haystack, at, needle.text.length),
    }));
}

export function matchIngredients(text: string, terms: AllergenTerm[], opts: { fragranceOn: boolean }): Match[] {
  const needles = terms
    .filter((term) => opts.fragranceOn || !term.requiresFragranceToggle)
    .map(toNeedle)
    .filter((needle) => needle.text.trim() !== '');

  const perIngredient = matchPerIngredient(text, needles);
  return [...perIngredient, ...matchWholeText(text, needles, perIngredient)];
}
