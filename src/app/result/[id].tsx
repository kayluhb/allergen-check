import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { checkAndSave } from '../../checkAndSave';
import { normalizeForMatch, splitIngredients } from '../../core/normalize';
import { allergenName } from '../../core/presets';
import type { CheckRecord, Level, Match, Source } from '../../core/types';
import { deleteCheck, getCheck, renameCheck } from '../../db/checks';
import { renameCachedProduct } from '../../db/products';
import { Button } from '../../ui/Button';
import { useFeedback } from '../../ui/Feedback';
import { Group } from '../../ui/Group';
import { Notice } from '../../ui/Notice';
import { Screen } from '../../ui/Screen';
import { Sheet } from '../../ui/Sheet';
import { TextField } from '../../ui/TextField';
import { colors, LABEL_REMINDER, radius, space, type, VERDICT } from '../../ui/theme';
import { VerdictHero } from '../../ui/VerdictBadge';
import { useRemoteRefresh } from '../../useRemoteRefresh';

const SOURCE_LABEL: Record<Source, string> = { barcode: 'Scanned barcode', photo: 'Label photo', text: 'Pasted text' };

const LEVEL_TONE: Record<Level, { color: string; tint: string }> = {
  definite: { color: VERDICT.contains.color, tint: VERDICT.contains.tint },
  check: { color: VERDICT.check.color, tint: VERDICT.check.tint },
};

function groupByAllergen(matches: Match[]) {
  const groups = new Map<string, Match[]>();
  for (const m of matches) groups.set(m.allergen, [...(groups.get(m.allergen) ?? []), m]);
  return [...groups.entries()];
}

function MatchGroup({ title, level, matches }: { title: string; level: Level; matches: Match[] }) {
  if (matches.length === 0) return null;
  const tone = LEVEL_TONE[level];
  return (
    <Group title={title}>
      {groupByAllergen(matches).map(([allergen, items]) => (
        <View key={allergen} style={styles.matchBlock}>
          <Text style={styles.allergen}>{allergenName(allergen)}</Text>
          {items.map((m, i) => (
            <View key={i} style={styles.matchRow}>
              <View style={[styles.matchDot, { backgroundColor: tone.color }]} />
              <Text style={[type.body, styles.flex]}>
                {m.ingredient}
                {m.ingredient.toLowerCase() !== m.term.toLowerCase() ? <Text style={styles.muted}> matches “{m.term}”</Text> : null}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </Group>
  );
}

function IngredientText({ check }: { check: CheckRecord }) {
  const flagged = new Map<string, Level>();
  for (const s of check.gemini.suggestions) flagged.set(normalizeForMatch(s.ingredient), 'check');
  for (const m of check.matches) {
    const key = normalizeForMatch(m.ingredient);
    if (flagged.get(key) !== 'definite') flagged.set(key, m.level);
  }
  const parts = splitIngredients(check.ingredientsText);
  if (parts.length === 0) return <Text style={[type.body, styles.muted]}>No ingredient text.</Text>;
  return (
    <Text style={styles.ingredients}>
      {parts.map((p, i) => {
        const level = flagged.get(normalizeForMatch(p));
        return (
          <Text key={i}>
            <Text style={level ? [styles.flagged, { color: LEVEL_TONE[level].color, backgroundColor: LEVEL_TONE[level].tint }] : undefined}>{p}</Text>
            {i < parts.length - 1 ? ', ' : ''}
          </Text>
        );
      })}
    </Text>
  );
}

export default function Result() {
  const { id, note } = useLocalSearchParams<{ id: string; note?: string }>();
  const { confirm, toast } = useFeedback();
  const [check, setCheck] = useState<CheckRecord | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [editDraft, setEditDraft] = useState<{ productName: string; brand: string } | null>(null);

  const reload = useCallback(() => {
    getCheck(Number(id)).then(setCheck);
  }, [id]);
  useEffect(reload, [reload]);
  useRemoteRefresh(reload);

  if (check === undefined) return <ActivityIndicator style={styles.loading} color={colors.primary} />;
  if (check === null) {
    return (
      <Screen footer={<Button title="Back to home" onPress={() => router.dismissTo('/')} />}>
        <Notice title="This product no longer exists">It may have been deleted from your products.</Notice>
      </Screen>
    );
  }

  const recheck = async () => {
    setBusy(true);
    try {
      await checkAndSave(
        {
          source: check.source,
          ingredientsText: check.ingredientsText,
          barcode: check.barcode,
          productName: check.productName,
          brand: check.brand,
          photoPath: check.photoPath,
        },
        check.id,
      );
      reload();
      toast('Checked again with your current allergen list');
    } catch (e) {
      toast(`Re-check failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this product?',
      message: 'It will be removed from your products, along with its label photo.',
      confirmLabel: 'Delete product',
      destructive: true,
    });
    if (!ok) return;
    await deleteCheck(check.id!);
    router.dismissTo('/');
    toast('Product deleted');
  };

  const saveProduct = async () => {
    const productName = editDraft?.productName.trim() || null;
    const brand = editDraft?.brand.trim() || null;
    setEditDraft(null);
    if (productName === check.productName && brand === check.brand) return;
    await renameCheck(check.id!, productName, brand);
    if (check.barcode) await renameCachedProduct(check.barcode, productName, brand);
    setCheck({ ...check, productName, brand });
    toast('Product updated');
  };

  const definite = check.matches.filter((m) => m.level === 'definite');
  const related = check.matches.filter((m) => m.level === 'check');
  const meta = [new Date(check.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }), SOURCE_LABEL[check.source]];
  if (check.barcode) meta.push(check.barcode);

  return (
    <Screen footer={<Button title="Done" onPress={() => router.dismissTo('/')} />}>
      <VerdictHero verdict={check.verdict}>
        {check.verdict === 'unknown' ? (
          <View style={styles.heroAction}>
            <Button
              title="Photograph label"
              icon="camera"
              compact
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: '/photo',
                  params: check.barcode ? { barcode: check.barcode, productName: check.productName ?? '', brand: check.brand ?? '' } : {},
                })
              }
            />
          </View>
        ) : null}
      </VerdictHero>

      <View style={styles.product}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Product: ${check.productName || 'Unnamed product'}${check.brand ? `, ${check.brand}` : ''}. Edit product`}
          onPress={() => setEditDraft({ productName: check.productName ?? '', brand: check.brand ?? '' })}
          style={({ pressed }) => [styles.nameRow, pressed && styles.pressed]}
        >
          <Text style={[type.title, styles.flexShrink]}>{check.productName || 'Unnamed product'}</Text>
          <Ionicons name="pencil" size={18} color={colors.primary} />
        </Pressable>
        {check.brand ? <Text style={[type.body, styles.muted]}>{check.brand}</Text> : null}
        <Text style={type.small}>{meta.join('  |  ')}</Text>
      </View>

      {note ? <Notice>{note}</Notice> : null}

      <MatchGroup title="Contains" level="definite" matches={definite} />
      <MatchGroup title="Related ingredients to check" level="check" matches={related} />

      {check.gemini.suggestions.length > 0 ? (
        <Group title="Gemini suggests checking" footnote="AI suggestions can be wrong. They never hide a match from your list.">
          {check.gemini.suggestions.map((s, i) => (
            <View key={i} style={styles.matchBlock}>
              <Text style={type.heading}>{s.ingredient}</Text>
              <Text style={styles.allergen}>{allergenName(s.allergen)}</Text>
              <Text style={[type.body, styles.muted]}>{s.reason}</Text>
            </View>
          ))}
        </Group>
      ) : null}

      {!check.gemini.ran ? (
        check.gemini.error === 'no-key' ? (
          <Notice title="AI review is off">
            <Text style={[type.body, styles.noticeText]}>Add a Gemini API key to get suggestions for related ingredients.</Text>
            <Text accessibilityRole="link" style={styles.link} onPress={() => router.push('/settings')}>
              Open Settings
            </Text>
          </Notice>
        ) : (
          <Notice title="AI review didn't run">{check.gemini.error ?? 'Unknown error.'}</Notice>
        )
      ) : null}

      <Group title="Ingredients checked">
        <View style={styles.ingredientsWrap}>
          <IngredientText check={check} />
        </View>
      </Group>

      <View style={styles.reminder}>
        <Ionicons name="eye-outline" size={18} color={colors.muted} />
        <Text style={[type.small, styles.flex]}>{LABEL_REMINDER}</Text>
      </View>

      <View style={styles.secondaryActions}>
        <View style={styles.flex}>
          <Button title="Re-check" icon="refresh" variant="secondary" compact onPress={recheck} busy={busy} />
        </View>
        <View style={styles.flex}>
          <Button title="Delete" icon="trash-outline" variant="danger" compact onPress={remove} />
        </View>
      </View>

      <Sheet visible={editDraft !== null} onClose={() => setEditDraft(null)}>
        <Text style={type.title}>Edit product</Text>
        <TextField
          label="Product name"
          value={editDraft?.productName ?? ''}
          onChangeText={(productName) => setEditDraft((d) => (d ? { ...d, productName } : d))}
          placeholder="Unnamed product"
          autoCapitalize="words"
          returnKeyType="next"
          autoFocus
        />
        <TextField
          label="Brand"
          value={editDraft?.brand ?? ''}
          onChangeText={(brand) => setEditDraft((d) => (d ? { ...d, brand } : d))}
          placeholder="Optional"
          hint={check.barcode ? 'Applies to every check of this barcode, including future scans.' : undefined}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={saveProduct}
        />
        <Button title="Save" icon="checkmark" onPress={saveProduct} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 48 },
  flex: { flex: 1 },
  muted: { color: colors.muted },
  heroAction: { alignSelf: 'flex-start', marginTop: space.sm },
  product: { gap: 2, paddingHorizontal: space.xs },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'flex-start', borderRadius: radius.sm },
  pressed: { opacity: 0.6 },
  flexShrink: { flexShrink: 1 },
  matchBlock: { padding: space.lg, gap: space.xs },
  allergen: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'capitalize' },
  matchRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  matchDot: { width: 8, height: 8, borderRadius: 4, marginTop: 8 },
  ingredientsWrap: { padding: space.lg },
  ingredients: { fontSize: 15, lineHeight: 24, color: colors.text },
  flagged: { fontWeight: '700', borderRadius: radius.sm },
  noticeText: { fontSize: 15, lineHeight: 21 },
  link: { color: colors.primary, fontWeight: '700', fontSize: 15, paddingTop: space.sm },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs },
  secondaryActions: { flexDirection: 'row', gap: space.md },
});
