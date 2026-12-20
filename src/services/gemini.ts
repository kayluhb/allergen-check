import type { Suggestion } from '../core/types';
import { fetchWithTimeout } from './http';

// Flash-Lite: ~1–2s per label photo with the same transcription as Flash, which took 17–240s or 503'd (measured 2026-12-20).
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
/** Tried once when the chosen model is overloaded, rate-limited, erroring or too slow. */
export const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

export const MODEL_OPTIONS = [
  { id: DEFAULT_MODEL, label: 'Flash-Lite 3.5 (recommended)' },
  { id: FALLBACK_MODEL, label: 'Flash-Lite 3.1 (fastest)' },
  { id: 'gemini-3.8-flash', label: 'Flash 3.8 (slow when busy)' },
];
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
/** Per attempt. Image requests upload ~400 KB; with one fallback attempt the worst case is 40s. */
const LABEL_TIMEOUT_MS = 20_000;

/** Overload (503), rate limit (429), server errors and timeouts are worth trying on another model; 4xx request errors aren't. */
class GeminiError extends Error {
  constructor(
    detail: string,
    readonly retryable: boolean,
  ) {
    super(`Gemini: ${detail}`);
  }
}

const isRetryableStatus = (status: number) => status === 429 || status >= 500;

export type GeminiConfig = { apiKey: string; model: string };

export type LabelExtraction = {
  productName: string | null;
  brand: string | null;
  ingredientsText: string;
  legible: boolean;
};

const LABEL_SCHEMA = {
  type: 'OBJECT',
  properties: {
    productName: { type: 'STRING', nullable: true },
    brand: { type: 'STRING', nullable: true },
    ingredientsText: { type: 'STRING' },
    legible: { type: 'BOOLEAN' },
  },
  required: ['ingredientsText', 'legible'],
};

const REVIEW_SCHEMA = {
  type: 'OBJECT',
  properties: {
    suggestions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          ingredient: { type: 'STRING' },
          allergen: { type: 'STRING' },
          reason: { type: 'STRING' },
        },
        required: ['ingredient', 'allergen', 'reason'],
      },
    },
  },
  required: ['suggestions'],
};

const LABEL_PROMPT = [
  'This is a photo of a personal-care or over-the-counter product label.',
  'Transcribe every ingredient section exactly as printed, in printed order: "Active ingredient(s)" (Drug Facts),',
  '"Inactive ingredients", "Ingredients", "May contain", and ingredient lists in any language.',
  'Keep each section heading followed by a colon, and separate ingredients with commas.',
  'Do not summarize, translate, correct, or normalize ingredient names.',
  'Return the product name and brand if they are visible, otherwise null.',
  'Set legible to false if any ingredient section is cut off, blurry, or cannot be read in full.',
].join(' ');

const reviewPrompt = (ingredientsText: string, allergens: string[]) =>
  [
    `A person has contact allergies to: ${allergens.join(', ')}.`,
    'From the ingredient list below, list every ingredient that is, contains, is a source of, or commonly cross-reacts with any of those allergens.',
    'Include allergen names written in any language.',
    'Give a one-sentence reason for each. If none, return an empty array.',
    '',
    `Ingredients: ${ingredientsText}`,
  ].join('\n');

async function requestJson<T>(
  parts: unknown[],
  responseSchema: object,
  cfg: GeminiConfig,
  fetchFn: typeof fetch,
  timeoutMs?: number,
): Promise<T> {
  let res: Response;
  try {
    res = await fetchWithTimeout(fetchFn, `${API_BASE}/${cfg.model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema },
      }),
    }, timeoutMs);
  } catch (e) {
    throw new GeminiError((e as Error).message, true);
  }
  if (!res.ok) throw new GeminiError(`HTTP ${res.status}`, isRetryableStatus(res.status));

  const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new GeminiError('empty response', true);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new GeminiError('response was not JSON', true);
  }
}

async function generateJson<T>(
  parts: unknown[],
  responseSchema: object,
  cfg: GeminiConfig,
  fetchFn: typeof fetch,
  timeoutMs?: number,
): Promise<T> {
  try {
    return await requestJson<T>(parts, responseSchema, cfg, fetchFn, timeoutMs);
  } catch (e) {
    const retryable = e instanceof GeminiError && e.retryable;
    if (!retryable || cfg.model === FALLBACK_MODEL) throw e;
    return requestJson<T>(parts, responseSchema, { ...cfg, model: FALLBACK_MODEL }, fetchFn, timeoutMs);
  }
}

export async function extractLabel(
  imageBase64Jpeg: string,
  cfg: GeminiConfig,
  fetchFn: typeof fetch = fetch,
): Promise<LabelExtraction> {
  const parts = [{ inline_data: { mime_type: 'image/jpeg', data: imageBase64Jpeg } }, { text: LABEL_PROMPT }];
  const r = await generateJson<Partial<LabelExtraction>>(parts, LABEL_SCHEMA, cfg, fetchFn, LABEL_TIMEOUT_MS);
  return {
    productName: r.productName ?? null,
    brand: r.brand ?? null,
    ingredientsText: r.ingredientsText ?? '',
    legible: r.legible === true,
  };
}

export async function reviewIngredients(
  ingredientsText: string,
  allergens: string[],
  cfg: GeminiConfig,
  fetchFn: typeof fetch = fetch,
): Promise<Suggestion[]> {
  const parts = [{ text: reviewPrompt(ingredientsText, allergens) }];
  const r = await generateJson<{ suggestions?: Suggestion[] }>(parts, REVIEW_SCHEMA, cfg, fetchFn);
  return Array.isArray(r.suggestions) ? r.suggestions : [];
}
