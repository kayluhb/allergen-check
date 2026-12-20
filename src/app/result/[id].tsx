import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { checkAndSave } from '../../checkAndSave';
import { normalizeForMatch, splitIngredients } from '../../core/normalize';
import { allergenName } from '../../core/presets';
import type { CheckRecord, Match } from '../../core/types';
import { deleteCheck, getCheck } from '../../db/checks';
import { Button } from '../../ui/Button';
import { colors, LABEL_REMINDER } from '../../ui/theme';
import { VerdictBadge } from '../../ui/VerdictBadge';

const geminiNote = (error?: string) =>
  error === 'no-key' ? 'add a Gemini API key in Settings to get AI suggestions' : (error ?? 'unknown error');

function groupByAllergen(matches: Match[]) {
  const groups = new Map<string, Match[]>();
  for (const m of matches) groups.set(m.allergen, [...(groups.get(m.allergen) ?? []), m]);
  return [...groups.entries()];
}

function MatchList({ title, matches }: { title: string; matches: Match[] }) {
  if (matches.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {groupByAllergen(matches).map(([allergen, items]) => (
        <View key={allergen} style={styles.group}>
          <Text style={styles.allergen}>{allergenName(allergen)}</Text>
          {items.map((m, i) => (
            <Text key={i} style={styles.item}>
              • {m.ingredient}
              {m.ingredient.toLowerCase() !== m.term.toLowerCase() ? <Text style={styles.muted}> (matches “{m.term}”)</Text> : null}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function IngredientText({ check }: { check: CheckRecord }) {
  const flagged = new Set([...check.matches.map((m) => m.ingredient), ...check.gemini.suggestions.map((s) => s.ingredient)].map(normalizeForMatch));
  const parts = splitIngredients(check.ingredientsText);
  if (parts.length === 0) return <Text style={styles.muted}>(no ingredient text)</Text>;
  return (
    <Text style={styles.ingredients}>
      {parts.map((p, i) => (
        <Text key={i} style={flagged.has(normalizeForMatch(p)) ? styles.bold : undefined}>
          {p}
          {i < parts.length - 1 ? ', ' : ''}
        </Text>
      ))}
    </Text>
  );
}

export default function Result() {
  const { id, note } = useLocalSearchParams<{ id: string; note?: string }>();
  const [check, setCheck] = useState<CheckRecord | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getCheck(Number(id)).then(setCheck);
  }, [id]);

  if (check === undefined) return <ActivityIndicator style={styles.loading} />;
  if (check === null) return <Text style={styles.container}>This check no longer exists.</Text>;

  const recheck = async () => {
    setBusy(true);
    try {
      const newId = await checkAndSave({
        source: check.source,
        ingredientsText: check.ingredientsText,
        barcode: check.barcode,
        productName: check.productName,
        brand: check.brand,
        photoPath: check.photoPath,
      });
      router.replace(`/result/${newId}`);
    } catch (e) {
      Alert.alert('Re-check failed', (e as Error).message);
      setBusy(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete this check?', 'It will be removed from your history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteCheck(check.id!);
          router.dismissTo('/');
        },
      },
    ]);

  const definite = check.matches.filter((m) => m.level === 'definite');
  const related = check.matches.filter((m) => m.level === 'check');
  const title = [check.brand, check.productName].filter(Boolean).join(' · ') || 'Unnamed product';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <VerdictBadge verdict={check.verdict} />
      <Text style={styles.title}>{title}</Text>
      {note ? <Text style={styles.muted}>{note}</Text> : null}
      <Text style={styles.muted}>
        {new Date(check.createdAt).toLocaleString()} · {check.source}
        {check.barcode ? ` · ${check.barcode}` : ''}
      </Text>

      <MatchList title="Contains" matches={definite} />
      <MatchList title="Check these (related or cross-reacting)" matches={related} />

      {check.gemini.suggestions.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Gemini suggests checking</Text>
          {check.gemini.suggestions.map((s, i) => (
            <Text key={i} style={styles.item}>
              • <Text style={styles.bold}>{s.ingredient}</Text> ({allergenName(s.allergen)}): {s.reason}
            </Text>
          ))}
        </View>
      ) : null}
      {!check.gemini.ran ? <Text style={styles.muted}>AI review didn't run: {geminiNote(check.gemini.error)}</Text> : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Ingredients checked</Text>
        <IngredientText check={check} />
      </View>

      <Text style={styles.reminder}>{LABEL_REMINDER}</Text>

      <View style={styles.actions}>
        <Button title="Done" onPress={() => router.dismissTo('/')} />
        <Button title="Re-check" variant="secondary" onPress={recheck} busy={busy} />
        <Button title="Delete" variant="danger" onPress={remove} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 40 },
  container: { padding: 16, gap: 10 },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted },
  section: { gap: 4, marginTop: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  group: { marginLeft: 4, gap: 2 },
  allergen: { fontWeight: '600', textTransform: 'capitalize', color: colors.text },
  item: { color: colors.text, fontSize: 15 },
  ingredients: { color: colors.text, fontSize: 15, lineHeight: 22 },
  bold: { fontWeight: '700' },
  reminder: { marginTop: 8, fontStyle: 'italic', color: colors.text },
  actions: { gap: 10, marginTop: 12 },
});
