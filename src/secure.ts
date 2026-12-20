import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

const API_KEY = 'gemini_api_key';

export const getApiKey = () => getItemAsync(API_KEY);

export async function setApiKey(k: string | null): Promise<void> {
  const trimmed = k?.trim();
  if (trimmed) await setItemAsync(API_KEY, trimmed);
  else await deleteItemAsync(API_KEY);
}
