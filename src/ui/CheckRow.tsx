import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CheckRecord } from '../core/types';
import { colors, space, VERDICT } from './theme';
import { VerdictPill } from './VerdictBadge';

const formatDate = (iso: string) => {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
};

export function CheckRow({ check }: { check: CheckRecord }) {
  return (
    <Link href={`/result/${check.id}`} asChild>
      <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <View style={[styles.bar, { backgroundColor: VERDICT[check.verdict].color }]} />
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={1}>
            {check.productName || 'Unnamed product'}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {[check.brand, formatDate(check.createdAt)].filter(Boolean).join(', ')}
          </Text>
        </View>
        <VerdictPill verdict={check.verdict} />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14, paddingRight: space.lg, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.sunken },
  bar: { width: 4, alignSelf: 'stretch', borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  body: { flex: 1, gap: 2, paddingLeft: space.xs },
  name: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.text },
  meta: { fontSize: 13, lineHeight: 18, color: colors.muted },
});
