import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CheckRecord } from '../core/types';
import { colors, radius, space, VERDICT } from './theme';

const TILE = 40;

/** Where the row's text starts, so dividers between rows can line up with it. */
export const CHECK_ROW_INSET = space.lg + TILE + space.md;

const formatDate = (iso: string) => {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
};

const fallbackName = ({ source, barcode }: CheckRecord) => {
  if (source === 'photo') return 'Photographed label';
  if (source === 'text') return 'Pasted ingredients';
  return barcode ? `Barcode ${barcode}` : 'Scanned product';
};

const summary = ({ verdict, matches }: CheckRecord) => {
  const relevant = verdict === 'contains' ? matches.filter((m) => m.level === 'definite') : matches;
  const allergens = [...new Set(relevant.map((m) => m.allergen))].join(', ');
  if (verdict === 'contains' && allergens) return `Contains ${allergens}`;
  if (verdict === 'check' && allergens) return `Check for ${allergens}`;
  return VERDICT[verdict].label;
};

export function CheckRow({ check, dateField = 'createdAt' }: { check: CheckRecord; dateField?: 'createdAt' | 'updatedAt' }) {
  const v = VERDICT[check.verdict];
  const name = check.productName || fallbackName(check);
  const verdictText = summary(check);
  const date = formatDate(dateField === 'updatedAt' ? (check.updatedAt ?? check.createdAt) : check.createdAt);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, check.brand, verdictText, date].filter(Boolean).join(', ')}
      onPress={() => router.push(`/result/${check.id}`)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.tile, { backgroundColor: v.tint }]}>
        <Ionicons name={v.icon} size={22} color={v.color} />
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
          {check.brand ? <Text style={styles.brand}>{`  ${check.brand}`}</Text> : null}
        </Text>
        <Text style={[styles.verdict, { color: v.color }]} numberOfLines={1}>
          {verdictText}
        </Text>
      </View>
      <View style={styles.trailing}>
        <Text style={styles.date}>{date}</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.faint} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 64, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.sunken },
  tile: { width: TILE, height: TILE, borderRadius: radius.sm + 2, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  name: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.text },
  brand: { fontSize: 14, fontWeight: '400', color: colors.muted },
  verdict: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  date: { fontSize: 13, lineHeight: 18, color: colors.faint },
});
