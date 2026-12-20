export type Level = 'definite' | 'check';

export type AllergenTerm = {
  id?: number;
  allergen: string;
  term: string;
  level: Level;
  requiresFragranceToggle: boolean;
};

export type Match = { allergen: string; term: string; level: Level; ingredient: string };

export type Suggestion = { ingredient: string; allergen: string; reason: string };

export type Verdict = 'contains' | 'unknown' | 'check' | 'clear';

export type Source = 'barcode' | 'photo' | 'text';

export type GeminiReview = { ran: boolean; suggestions: Suggestion[]; error?: string };

export type CheckRecord = {
  id?: number;
  createdAt: string;
  updatedAt?: string;
  source: Source;
  barcode: string | null;
  productName: string | null;
  brand: string | null;
  ingredientsText: string;
  verdict: Verdict;
  matches: Match[];
  gemini: GeminiReview;
  photoPath: string | null;
};
