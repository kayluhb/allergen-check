import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getSyncConfig, setSyncConfig } from '../secure';
import { getSyncStatus, onSyncStatus, resetSync, syncNow, type SyncStatus } from '../sync/sync';
import { Button } from './Button';
import { useFeedback } from './Feedback';
import { Group } from './Group';
import { TextField } from './TextField';
import { colors, space, type } from './theme';

const FOOTNOTE =
  'Copies your history, allergen list and settings to your own Cloudflare website so you can see and edit them on a computer. Label photos and your Gemini key stay on this phone.';

const statusText = (s: SyncStatus) => {
  if (s.syncing) return 'Syncing…';
  if (s.error) return s.error;
  if (!s.lastSyncedAt) return 'Not synced yet';
  return `Last synced ${new Date(s.lastSyncedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;
};

export function SyncSettings() {
  const { confirm, toast } = useFeedback();
  const [savedUrl, setSavedUrl] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [status, setStatus] = useState(getSyncStatus);

  useEffect(() => onSyncStatus(setStatus), []);
  useEffect(() => {
    getSyncConfig().then((c) => {
      setSavedUrl(c?.url ?? null);
      setUrl(c?.url ?? '');
    });
  }, []);

  const connected = savedUrl !== null;
  const trimmedUrl = url.trim().replace(/\/+$/, '');
  const validUrl = /^https:\/\/\S+$/.test(trimmedUrl);

  const sync = () =>
    syncNow()
      .then(() => toast('Synced'))
      .catch(() => {});

  const save = async () => {
    const current = await getSyncConfig();
    await setSyncConfig({ url: trimmedUrl, token: token.trim() || current?.token || '' });
    if (current?.url !== trimmedUrl) await resetSync();
    setSavedUrl(trimmedUrl);
    setToken('');
    sync();
  };

  const disconnect = async () => {
    const ok = await confirm({
      title: 'Stop syncing?',
      message: 'Nothing is deleted. The website keeps what it has, and this phone keeps its own copy.',
      confirmLabel: 'Stop syncing',
      destructive: true,
    });
    if (!ok) return;
    await setSyncConfig(null);
    setSavedUrl(null);
    setUrl('');
    toast('Sync turned off');
  };

  return (
    <Group title="Website sync" footnote={FOOTNOTE}>
      <View style={styles.block}>
        {connected ? (
          <View style={styles.status}>
            <Ionicons
              name={status.error ? 'alert-circle' : 'cloud-done-outline'}
              size={20}
              color={status.error ? colors.danger : '#1D7044'}
            />
            <Text style={[type.body, styles.flex]}>{statusText(status)}</Text>
          </View>
        ) : null}
        <TextField
          label="Website address"
          value={url}
          onChangeText={setUrl}
          placeholder="https://allergen-check.example.workers.dev"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <TextField
          label="Access token"
          value={token}
          onChangeText={setToken}
          placeholder={connected ? 'Saved. Paste a new one to replace it' : 'Paste the token from the website setup'}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
        />
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              title={connected ? 'Save' : 'Connect'}
              compact
              onPress={save}
              disabled={!validUrl || (!connected && !token.trim()) || (trimmedUrl === savedUrl && !token.trim())}
            />
          </View>
          {connected ? (
            <View style={styles.flex}>
              <Button title="Sync now" icon="sync" compact variant="tonal" onPress={sync} busy={status.syncing} />
            </View>
          ) : null}
        </View>
        {connected ? <Button title="Stop syncing" compact variant="ghost" onPress={disconnect} /> : null}
      </View>
    </Group>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space.sm },
  block: { padding: space.lg, gap: space.md },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
