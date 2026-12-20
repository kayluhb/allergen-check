import { DEFAULT_MODEL } from '../services/gemini';
import { getDb, notifyLocalChange, now } from './db';

const FRAGRANCE_KEY = 'fragrance_on';
const MODEL_KEY = 'gemini_model';

async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row?.value ?? null;
}

async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value, updated_at, dirty) VALUES (?, ?, ?, 1)', [key, value, now()]);
  notifyLocalChange();
}

export async function getFragranceOn(): Promise<boolean> {
  return (await getSetting(FRAGRANCE_KEY)) !== 'false';
}

export const setFragranceOn = (v: boolean) => setSetting(FRAGRANCE_KEY, String(v));

export async function getModel(): Promise<string> {
  return (await getSetting(MODEL_KEY))?.trim() || DEFAULT_MODEL;
}

export const setModel = (m: string) => setSetting(MODEL_KEY, m.trim());
