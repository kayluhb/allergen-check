import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { getFragranceOn, getModel, setFragranceOn, setModel } from '../db/settings';
import { getApiKey, setApiKey } from '../secure';
import { DEFAULT_MODEL, FALLBACK_MODEL, MODEL_OPTIONS } from '../services/gemini';
import { Button } from '../ui/Button';
import { colors } from '../ui/theme';

const PRIVACY_NOTE = "On Google's free tier, photos and text you send to Gemini may be used by Google to improve its products.";
const FRAGRANCE_HELP =
  "Flags fragrance cross-reactors (such as balsam of Peru and cinnamates) as 'check' for allergens that list them, like propolis. Ask your dermatologist whether you need these.";
const KEY_URL = 'https://aistudio.google.com/apikey';

/** The listed models, plus a previously saved one that is no longer listed so it stays visible. */
const modelOptions = (current: string) =>
  MODEL_OPTIONS.some((o) => o.id === current) ? MODEL_OPTIONS : [...MODEL_OPTIONS, { id: current, label: `${current} (saved earlier)` }];

export default function Settings() {
  const [hasKey, setHasKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const [fragranceOn, setFragrance] = useState(true);
  const [model, setModelDraft] = useState(DEFAULT_MODEL);

  useFocusEffect(
    useCallback(() => {
      getApiKey().then((k) => setHasKey(Boolean(k)));
      getFragranceOn().then(setFragrance);
      getModel().then(setModelDraft);
    }, []),
  );

  const saveKey = async () => {
    await setApiKey(keyDraft);
    setKeyDraft('');
    setHasKey(Boolean(keyDraft.trim()));
  };

  const removeKey = async () => {
    await setApiKey(null);
    setHasKey(false);
  };

  const toggleFragrance = async (v: boolean) => {
    setFragrance(v);
    await setFragranceOn(v);
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.heading}>Gemini API key</Text>
      <Text style={styles.muted}>{hasKey ? 'Key saved.' : 'No key saved. Label photos and AI suggestions need one.'}</Text>
      <TextInput
        style={styles.input}
        value={keyDraft}
        onChangeText={setKeyDraft}
        placeholder={hasKey ? 'Paste a new key to replace it' : 'Paste your key'}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button title="Save key" onPress={saveKey} disabled={!keyDraft.trim()} />
        </View>
        {hasKey ? (
          <View style={styles.flex}>
            <Button title="Remove key" variant="danger" onPress={removeKey} />
          </View>
        ) : null}
      </View>
      <Text style={styles.link} onPress={() => Linking.openURL(KEY_URL)}>
        Get a free key at aistudio.google.com/apikey
      </Text>
      <Text style={styles.muted}>{PRIVACY_NOTE}</Text>

      <View style={[styles.row, styles.section]}>
        <Text style={[styles.heading, styles.flex]}>Fragrance cross-reactors</Text>
        <Switch value={fragranceOn} onValueChange={toggleFragrance} />
      </View>
      <Text style={styles.muted}>{FRAGRANCE_HELP}</Text>

      <Text style={[styles.heading, styles.section]}>Gemini model</Text>
      {modelOptions(model).map((option) => (
        <Pressable
          key={option.id}
          accessibilityRole="radio"
          accessibilityState={{ selected: option.id === model }}
          style={[styles.option, option.id === model && styles.optionOn]}
          onPress={() => {
            setModelDraft(option.id);
            setModel(option.id);
          }}
        >
          <Text style={[styles.optionText, option.id === model && styles.optionTextOn]}>{option.label}</Text>
        </Pressable>
      ))}
      <Text style={styles.muted}>If the chosen model is busy or slow, the app tries {FALLBACK_MODEL} once.</Text>

      <Link href="/allergens" style={[styles.link, styles.section]}>
        Edit allergen list →
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  heading: { fontSize: 17, fontWeight: '700', color: colors.text },
  section: { marginTop: 20 },
  muted: { color: colors.muted },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  link: { color: colors.primary, fontSize: 16, paddingVertical: 6 },
  option: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12 },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  optionText: { fontSize: 16, color: colors.text },
  optionTextOn: { color: 'white', fontWeight: '600' },
});
