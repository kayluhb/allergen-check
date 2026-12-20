import type { CheckDeps } from './core/runCheck';
import { getFragranceOn, getModel } from './db/settings';
import { listTerms } from './db/terms';
import { getApiKey } from './secure';

export async function loadCheckDeps(): Promise<CheckDeps> {
  const [terms, fragranceOn, model, apiKey] = await Promise.all([listTerms(), getFragranceOn(), getModel(), getApiKey()]);
  return { terms, fragranceOn, gemini: apiKey ? { apiKey, model } : null };
}
