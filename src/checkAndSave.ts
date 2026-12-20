import { runCheck, type CheckInput } from './core/runCheck';
import { saveCheck } from './db/checks';
import { loadCheckDeps } from './useCheckDeps';

/** Runs a check with the current allergen list and settings, saves it, and returns its id. */
export async function checkAndSave(input: CheckInput): Promise<number> {
  const record = await runCheck(input, await loadCheckDeps());
  return saveCheck(record);
}
