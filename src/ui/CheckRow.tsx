import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CheckRecord } from '../core/types';
import { colors } from './theme';
import { VerdictDot } from './VerdictBadge';

const formatDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function CheckRow({ check }: { check: CheckRecord }) {
  return (
    <Link href={`/result/${check.id}`} asChild>
      <Pressable style={styles.row}>
        <VerdictDot verdict={check.verdict} />
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={1}>
            {check.productName || 'Unnamed product'}
          </Text>
          {check.brand ? <Text style={styles.brand}>{check.brand}</Text> : null}
        </View>
        <Text style={styles.date}>{formatDate(check.createdAt)}</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  body: { flex: 1 },
  name: { fontSize: 16, color: colors.text },
  brand: { fontSize: 13, color: colors.muted },
  date: { fontSize: 13, color: colors.muted },
});
