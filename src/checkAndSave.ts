import { runCheck, type CheckInput } from './core/runCheck';
import { saveCheck } from './db/checks';
import { loadCheckDeps } from './useCheckDeps';

/**
 * Runs a check with the current allergen list and saves it as the product's one entry, and returns its id.
 * Pass `existingId` to re-check an entry in place.
 */
export async function checkAndSave(input: CheckInput, existingId?: number): Promise<number> {
  const record = await runCheck(input, await loadCheckDeps());
  return saveCheck(record, existingId);
}
