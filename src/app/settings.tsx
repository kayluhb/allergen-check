import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Switch, Text, View } from 'react-native';

import { getFragranceOn, getModel, setFragranceOn, setModel } from '../db/settings';
import { getApiKey, setApiKey } from '../secure';
import { DEFAULT_MODEL, FALLBACK_MODEL, MODEL_OPTIONS } from '../services/gemini';
import { Button } from '../ui/Button';
import { useFeedback } from '../ui/Feedback';
import { Group, Row } from '../ui/Group';
import { Screen } from '../ui/Screen';
import { SyncSettings } from '../ui/SyncSettings';
import { TextField } from '../ui/TextField';
import { colors, space, type } from '../ui/theme';
import { useRemoteRefresh } from '../useRemoteRefresh';

const PRIVACY_NOTE = "On Google's free tier, photos and text you send to Gemini may be used by Google to improve its products.";
const FRAGRANCE_HELP =
  "Flags fragrance cross-reactors (such as balsam of Peru and cinnamates) as 'check' for allergens that list them, like propolis. Ask your dermatologist whether you need these.";
const KEY_URL = 'https://aistudio.google.com/apikey';

/** The listed models, plus a previously saved one that is no longer listed so it stays visible. */
const modelOptions = (current: string) =>
  MODEL_OPTIONS.some((o) => o.id === current) ? MODEL_OPTIONS : [...MODEL_OPTIONS, { id: current, label: `${current} (saved earlier)` }];

export default function Settings() {
  const { confirm, toast } = useFeedback();
  const [hasKey, setHasKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const [fragranceOn, setFragrance] = useState(true);
  const [model, setModelDraft] = useState(DEFAULT_MODEL);

  const reload = useCallback(() => {
    getApiKey().then((k) => setHasKey(Boolean(k)));
    getFragranceOn().then(setFragrance);
    getModel().then(setModelDraft);
  }, []);
  useFocusEffect(reload);
  useRemoteRefresh(reload);

  const saveKey = async () => {
    await setApiKey(keyDraft);
    setKeyDraft('');
    setHasKey(Boolean(keyDraft.trim()));
    toast(hasKey ? 'API key replaced' : 'API key saved');
  };

  const removeKey = async () => {
    const ok = await confirm({
      title: 'Remove your API key?',
      message: 'Label photos and AI suggestions will stop working until you add a key again.',
      confirmLabel: 'Remove key',
      destructive: true,
    });
    if (!ok) return;
    await setApiKey(null);
    setHasKey(false);
    toast('API key removed');
  };

  const toggleFragrance = async (v: boolean) => {
    setFragrance(v);
    await setFragranceOn(v);
  };

  return (
    <Screen>
      <Group title="What to look for" footnote={FRAGRANCE_HELP}>
        <Row icon="list" title="Allergen list" subtitle="The names the app flags, and how strongly" onPress={() => router.push('/allergens')} />
        <Row
          icon="flower-outline"
          title="Fragrance cross-reactors"
          trailing={
            <Switch
              value={fragranceOn}
              onValueChange={toggleFragrance}
              trackColor={{ true: colors.primary, false: colors.border }}
              thumbColor="white"
              accessibilityLabel="Fragrance cross-reactors"
            />
          }
        />
      </Group>

      <Group title="Gemini API key" footnote={PRIVACY_NOTE}>
        <View style={styles.keyBlock}>
          <View style={styles.keyStatus}>
            <Ionicons name={hasKey ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={hasKey ? '#1D7044' : colors.faint} />
            <Text style={[type.body, styles.flex]}>{hasKey ? 'Key saved on this phone' : 'No key yet. Label photos and AI suggestions need one.'}</Text>
          </View>
          <TextField
            value={keyDraft}
            onChangeText={setKeyDraft}
            placeholder={hasKey ? 'Paste a new key to replace it' : 'Paste your key'}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => keyDraft.trim() && saveKey()}
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button title={hasKey ? 'Replace key' : 'Save key'} compact onPress={saveKey} disabled={!keyDraft.trim()} />
            </View>
            {hasKey ? (
              <View style={styles.flex}>
                <Button title="Remove key" compact variant="danger" onPress={removeKey} />
              </View>
            ) : null}
          </View>
        </View>
        <Row icon="open-outline" title="Get a free key" subtitle="aistudio.google.com/apikey" onPress={() => Linking.openURL(KEY_URL)} chevron={false} />
      </Group>

      <Group title="AI model" footnote={`If the chosen model is busy or slow, the app tries ${FALLBACK_MODEL} once.`}>
        {modelOptions(model).map((option) => {
          const on = option.id === model;
          return (
            <Row
              key={option.id}
              title={option.label}
              chevron={false}
              onPress={() => {
                setModelDraft(option.id);
                setModel(option.id);
              }}
              trailing={<Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? colors.primary : colors.faint} />}
            />
          );
        })}
      </Group>

      <SyncSettings />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space.sm },
  keyBlock: { padding: space.lg, gap: space.md },
  keyStatus: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
