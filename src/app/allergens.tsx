import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ALLERGEN_PRESETS, allergenName, presetTerms } from '../core/presets';
import type { AllergenTerm, Level } from '../core/types';
import { addTerm, addTerms, deleteTerm, listTerms, updateTerm } from '../db/terms';
import { Button } from '../ui/Button';
import { colors, VERDICT_COLOR } from '../ui/theme';

const LEVEL_LABEL: Record<Level, string> = { definite: 'Definite', check: 'Check' };
const LEVELS: Level[] = ['definite', 'check'];

function TermChip({ term, onToggle, onDelete }: { term: AllergenTerm; onToggle: () => void; onDelete: () => void }) {
  return (
    <View style={styles.termRow}>
      <Pressable style={styles.flex} onPress={onToggle} accessibilityHint="Switches between definite and check">
        <Text style={styles.term}>
          {term.term}
          {term.requiresFragranceToggle ? <Text style={styles.tag}>  fragrance</Text> : null}
        </Text>
      </Pressable>
      <Text style={styles.delete} onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Delete ${term.term}`}>
        ✕
      </Text>
    </View>
  );
}

export default function Allergens() {
  const [terms, setTerms] = useState<AllergenTerm[]>([]);
  const [newAllergen, setNewAllergen] = useState('');
  const [newTerm, setNewTerm] = useState('');
  const [newLevel, setNewLevel] = useState<Level>('definite');

  const reload = useCallback(() => {
    listTerms().then(setTerms);
  }, []);
  useFocusEffect(reload);

  const allergens = [...new Set(terms.map((t) => t.allergen))];

  const setLevel = async (t: AllergenTerm, level: Level) => {
    await updateTerm({ ...t, id: t.id!, level });
    reload();
  };

  /** Promoting is always safe; demoting a definite term turns future red results amber, so confirm it. */
  const toggle = (t: AllergenTerm) => {
    if (t.level === 'check') return setLevel(t, 'definite');
    Alert.alert(`Make “${t.term}” a Check term?`, 'Products containing it will show amber instead of red.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Make Check', style: 'destructive', onPress: () => setLevel(t, 'check') },
    ]);
  };

  const remove = (t: AllergenTerm) =>
    Alert.alert(`Remove “${t.term}”?`, 'The app will stop flagging it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deleteTerm(t.id!);
          reload();
        },
      },
    ]);

  const addPreset = async (id: string) => {
    await addTerms(presetTerms([id]));
    reload();
  };

  const add = async () => {
    await addTerm({ allergen: newAllergen.trim().toLowerCase(), term: newTerm.trim(), level: newLevel, requiresFragranceToggle: false });
    setNewTerm('');
    reload();
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.muted}>
        Tap a term to switch it between Definite (red) and Check (amber). End a term with * to match it inside longer words
        (for example “lanol*” matches “Lanolinalkohol”).
      </Text>
      {allergens.length === 0 ? (
        <Text style={styles.message}>No allergens yet. Add yours from the library below, or add your own terms.</Text>
      ) : null}

      {allergens.map((allergen) => (
        <View key={allergen} style={styles.section}>
          <Text style={styles.heading}>{allergenName(allergen)}</Text>
          {LEVELS.map((level) => {
            const items = terms.filter((t) => t.allergen === allergen && t.level === level);
            if (items.length === 0) return null;
            return (
              <View key={level} style={styles.group}>
                <Text style={[styles.levelTitle, { color: level === 'definite' ? VERDICT_COLOR.contains : VERDICT_COLOR.check }]}>
                  {LEVEL_LABEL[level]}
                </Text>
                {items.map((t) => (
                  <TermChip key={t.id} term={t} onToggle={() => toggle(t)} onDelete={() => remove(t)} />
                ))}
              </View>
            );
          })}
        </View>
      ))}

      <View style={styles.section}>
        <Text style={styles.heading}>Library</Text>
        <Text style={styles.muted}>Starting points from common patch-test allergens. Edit them with your dermatologist's advice.</Text>
        {ALLERGEN_PRESETS.filter((p) => !allergens.includes(p.id)).map((p) => (
          <View key={p.id} style={styles.termRow}>
            <Text style={[styles.term, styles.flex]}>{p.name}</Text>
            <Text style={styles.addPreset} accessibilityRole="button" onPress={() => addPreset(p.id)}>
              Add
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.heading}>Add term</Text>
        <Text style={styles.label}>Allergen</Text>
        <View style={styles.chips}>
          {allergens.map((a) => (
            <Text key={a} style={[styles.chip, newAllergen === a && styles.chipOn]} onPress={() => setNewAllergen(a)}>
              {allergenName(a)}
            </Text>
          ))}
        </View>
        <TextInput style={styles.input} value={newAllergen} onChangeText={setNewAllergen} placeholder="or type a new allergen" autoCapitalize="none" />
        <Text style={styles.label}>Term (as it appears on labels)</Text>
        <TextInput style={styles.input} value={newTerm} onChangeText={setNewTerm} autoCapitalize="none" />
        <View style={styles.chips}>
          {LEVELS.map((l) => (
            <Text key={l} style={[styles.chip, newLevel === l && styles.chipOn]} onPress={() => setNewLevel(l)}>
              {LEVEL_LABEL[l]}
            </Text>
          ))}
        </View>
        <Button title="Add" onPress={add} disabled={!newAllergen.trim() || !newTerm.trim()} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  section: { marginTop: 16, gap: 6 },
  heading: { fontSize: 18, fontWeight: '700', textTransform: 'capitalize', color: colors.text },
  group: { gap: 2 },
  levelTitle: { fontWeight: '700', marginTop: 4 },
  termRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  flex: { flex: 1 },
  term: { fontSize: 16, color: colors.text },
  tag: { fontSize: 12, color: colors.muted },
  delete: { fontSize: 18, color: colors.muted, paddingHorizontal: 12 },
  muted: { color: colors.muted },
  message: { fontSize: 16, color: colors.text, marginTop: 12 },
  addPreset: { color: colors.primary, fontSize: 16, fontWeight: '600', paddingHorizontal: 12 },
  label: { fontWeight: '600', color: colors.text, marginTop: 4 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12, textTransform: 'capitalize', color: colors.text },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary, color: 'white' },
});
