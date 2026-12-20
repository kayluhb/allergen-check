import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

const API_KEY = 'gemini_api_key';
const SYNC_URL = 'sync_url';
const SYNC_TOKEN = 'sync_token';

async function setOrDelete(key: string, value: string | null): Promise<void> {
  const trimmed = value?.trim();
  if (trimmed) await setItemAsync(key, trimmed);
  else await deleteItemAsync(key);
}

export const getApiKey = () => getItemAsync(API_KEY);

export const setApiKey = (k: string | null) => setOrDelete(API_KEY, k);

export type SyncConfig = { url: string; token: string };

export async function getSyncConfig(): Promise<SyncConfig | null> {
  const [url, token] = await Promise.all([getItemAsync(SYNC_URL), getItemAsync(SYNC_TOKEN)]);
  return url && token ? { url, token } : null;
}

export async function setSyncConfig(c: SyncConfig | null): Promise<void> {
  await Promise.all([setOrDelete(SYNC_URL, c?.url.replace(/\/+$/, '') ?? null), setOrDelete(SYNC_TOKEN, c?.token ?? null)]);
}
