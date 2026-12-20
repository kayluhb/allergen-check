import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ALLERGEN_PRESETS, allergenName, presetTerms } from '../core/presets';
import type { AllergenTerm, Level } from '../core/types';
import { addTerm, addTerms, deleteAllergen, deleteTerm, listTerms, updateTerm } from '../db/terms';
import { Button } from '../ui/Button';
import { useFeedback } from '../ui/Feedback';
import { Group } from '../ui/Group';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { Sheet } from '../ui/Sheet';
import { TextField } from '../ui/TextField';
import { colors, radius, space, type, VERDICT } from '../ui/theme';
import { useRemoteRefresh } from '../useRemoteRefresh';

const LEVELS: Level[] = ['definite', 'check'];
const LEVEL_STYLE: Record<Level, { label: string; help: string; color: string; tint: string }> = {
  definite: { label: 'Definite', help: 'Shows red', color: VERDICT.contains.color, tint: VERDICT.contains.tint },
  check: { label: 'Check', help: 'Shows amber', color: VERDICT.check.color, tint: VERDICT.check.tint },
};

function LevelPill({ level, onPress, term }: { level: Level; onPress: () => void; term: string }) {
  const s = LEVEL_STYLE[level];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${term}: ${s.label}`}
      accessibilityHint="Switches between Definite and Check"
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.levelPill, { backgroundColor: s.tint, opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={[styles.levelText, { color: s.color }]}>{s.label}</Text>
      <Ionicons name="swap-horizontal" size={13} color={s.color} />
    </Pressable>
  );
}

function TermRow({ term, onToggle, onRemove }: { term: AllergenTerm; onToggle: () => void; onRemove: () => void }) {
  return (
    <View style={styles.termRow}>
      <View style={styles.flex}>
        <Text style={type.body}>{term.term}</Text>
        {term.requiresFragranceToggle ? <Text style={type.small}>Only when fragrance cross-reactors are on</Text> : null}
      </View>
      <LevelPill level={term.level} term={term.term} onPress={onToggle} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${term.term}`}
        hitSlop={8}
        onPress={onRemove}
        style={({ pressed }) => [styles.remove, pressed && { backgroundColor: colors.sunken }]}
      >
        <Ionicons name="close" size={18} color={colors.muted} />
      </Pressable>
    </View>
  );
}

/** `fixed` means the sheet was opened from an allergen's own section, so the allergen isn't editable. */
type Draft = { allergen: string; term: string; level: Level; fixed: boolean };

export default function Allergens() {
  const { confirm, toast } = useFeedback();
  const [terms, setTerms] = useState<AllergenTerm[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);

  const reload = useCallback(() => {
    listTerms().then(setTerms);
  }, []);
  useFocusEffect(reload);
  useRemoteRefresh(reload);

  const allergens = [...new Set(terms.map((t) => t.allergen))];

  const setLevel = async (t: AllergenTerm, level: Level) => {
    await updateTerm({ ...t, id: t.id!, level });
    reload();
  };

  /** Promoting is always safe; demoting a definite term turns future red results amber, so confirm it. */
  const toggle = async (t: AllergenTerm) => {
    if (t.level === 'check') return setLevel(t, 'definite');
    const ok = await confirm({
      title: `Make “${t.term}” a Check term?`,
      message: 'Products containing it will show amber instead of red.',
      confirmLabel: 'Make it Check',
      destructive: true,
    });
    if (ok) setLevel(t, 'check');
  };

  const remove = async (t: AllergenTerm) => {
    await deleteTerm(t.id!);
    reload();
    toast(`Removed “${t.term}”. The app won't flag it anymore.`, {
      actionLabel: 'Undo',
      onAction: async () => {
        await addTerm(t);
        reload();
      },
    });
  };

  const removeAllergen = async (allergen: string) => {
    const name = allergenName(allergen);
    const allergenTerms = terms.filter((t) => t.allergen === allergen);
    const ok = await confirm({
      title: `Remove ${name}?`,
      message: `This removes all ${allergenTerms.length} ${allergenTerms.length === 1 ? 'term' : 'terms'} under ${name}.`,
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    await deleteAllergen(allergen);
    reload();
    toast(`Removed ${name}.`, {
      actionLabel: 'Undo',
      onAction: async () => {
        await addTerms(allergenTerms);
        reload();
      },
    });
  };

  const addPreset = async (id: string) => {
    await addTerms(presetTerms([id]));
    reload();
    toast(`Added ${allergenName(id)}`);
  };

  const openDraft = (allergen = '') => {
    setDraftError(null);
    setDraft({ allergen, term: '', level: 'definite', fixed: Boolean(allergen) });
  };

  const saveDraft = async () => {
    if (!draft) return;
    const allergen = draft.allergen.trim().toLowerCase();
    const term = draft.term.trim();
    if (terms.some((t) => t.allergen === allergen && t.term.toLowerCase() === term.toLowerCase())) {
      return setDraftError(`“${term}” is already on the ${allergenName(allergen)} list.`);
    }
    await addTerm({ allergen, term, level: draft.level, requiresFragranceToggle: false });
    setDraft(null);
    reload();
    toast(`Added “${term}”`);
  };

  return (
    <Screen footer={<Button title="Add an allergen" icon="add" variant="tonal" onPress={() => openDraft()} />}>
      <Notice>
        {'Definite terms turn a result red. Check terms turn it amber. Tap a term’s level to switch it. End a term with * to match inside longer words, so “lanol*” matches “Lanolinalkohol”.'}
      </Notice>
      {allergens.length === 0 ? <Notice>No allergens yet. Add yours from the library below, or add your own.</Notice> : null}

      {allergens.map((allergen) => (
        <Group
          key={allergen}
          title={allergenName(allergen).charAt(0).toUpperCase() + allergenName(allergen).slice(1)}
          action={
            <View style={styles.groupActions}>
              <Pressable accessibilityRole="button" onPress={() => openDraft(allergen)} hitSlop={8} style={styles.addTerm}>
                <Ionicons name="add" size={18} color={colors.primary} />
                <Text style={styles.addTermText}>Add term</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${allergenName(allergen)}`}
                onPress={() => removeAllergen(allergen)}
                hitSlop={8}
                style={styles.removeAllergen}
              >
                <Text style={styles.removeAllergenText}>Remove</Text>
              </Pressable>
            </View>
          }
        >
          {LEVELS.flatMap((level) => terms.filter((t) => t.allergen === allergen && t.level === level)).map((t) => (
            <TermRow key={t.id} term={t} onToggle={() => toggle(t)} onRemove={() => remove(t)} />
          ))}
        </Group>
      ))}

      {ALLERGEN_PRESETS.some((p) => !allergens.includes(p.id)) ? (
        <Group title="Library" footnote="Starting points from common patch-test allergens. Edit them with your dermatologist's advice.">
          {ALLERGEN_PRESETS.filter((p) => !allergens.includes(p.id)).map((p) => (
            <View key={p.id} style={styles.libraryRow}>
              <Text style={[type.body, styles.libraryName]}>{p.name}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Add ${p.name}`} onPress={() => addPreset(p.id)} hitSlop={8} style={styles.addTerm}>
                <Ionicons name="add" size={18} color={colors.primary} />
                <Text style={styles.addTermText}>Add</Text>
              </Pressable>
            </View>
          ))}
        </Group>
      ) : null}

      <Sheet visible={draft !== null} onClose={() => setDraft(null)}>
        {draft ? (
          <>
            <Text style={type.title}>{draft.fixed ? `Add a ${allergenName(draft.allergen)} term` : 'Add a term'}</Text>
            {draftError ? <Notice tone="error">{draftError}</Notice> : null}
            {draft.fixed ? null : (
              <View style={styles.field}>
                <TextField
                  label="Allergen"
                  value={draft.allergen}
                  onChangeText={(allergen) => setDraft({ ...draft, allergen })}
                  placeholder="For example, nickel"
                  autoCapitalize="none"
                  autoFocus
                />
                <View style={styles.chips}>
                  {allergens.map((a) => (
                    <Pressable
                      key={a}
                      accessibilityRole="button"
                      accessibilityState={{ selected: draft.allergen === a }}
                      onPress={() => setDraft({ ...draft, allergen: a })}
                      style={[styles.chip, draft.allergen === a && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, draft.allergen === a && styles.chipTextOn]}>{allergenName(a)}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            <TextField
              label="Term, as it appears on labels"
              value={draft.term}
              onChangeText={(term) => {
                setDraftError(null);
                setDraft({ ...draft, term });
              }}
              placeholder="For example, lanolin alcohol"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus={draft.fixed}
            />
            <View style={styles.segment} accessibilityRole="radiogroup">
              {LEVELS.map((l) => {
                const on = draft.level === l;
                const s = LEVEL_STYLE[l];
                return (
                  <Pressable
                    key={l}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => setDraft({ ...draft, level: l })}
                    style={[styles.segmentItem, on && { backgroundColor: s.tint, borderColor: s.color }]}
                  >
                    <Text style={[styles.segmentLabel, on && { color: s.color }]}>{s.label}</Text>
                    <Text style={type.small}>{s.help}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Button title="Add term" icon="add" onPress={saveDraft} disabled={!draft.allergen.trim() || !draft.term.trim()} />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  libraryRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 56 },
  libraryName: { flex: 1 },
  flex: { flex: 1, gap: 2 },
  termRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.lg, paddingRight: space.sm, paddingVertical: 10, minHeight: 56 },
  levelPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 10 },
  levelText: { fontSize: 13, fontWeight: '700' },
  remove: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  groupActions: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  addTerm: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4 },
  addTermText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  removeAllergen: { paddingVertical: 4 },
  removeAllergenText: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  field: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: colors.sunken },
  chipOn: { backgroundColor: colors.text },
  chipText: { fontSize: 14, color: colors.text, textTransform: 'capitalize' },
  chipTextOn: { color: 'white' },
  segment: { flexDirection: 'row', gap: space.sm },
  segmentItem: { flex: 1, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, padding: space.md, gap: 2 },
  segmentLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
});
