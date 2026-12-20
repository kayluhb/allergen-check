import { StyleSheet, Text, View } from 'react-native';

import type { Verdict } from '../core/types';
import { VERDICT_COLOR, VERDICT_LABEL } from './theme';

export function VerdictDot({ verdict }: { verdict: Verdict }) {
  return <View accessibilityLabel={VERDICT_LABEL[verdict]} style={[styles.dot, { backgroundColor: VERDICT_COLOR[verdict] }]} />;
}

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <View style={[styles.badge, { backgroundColor: VERDICT_COLOR[verdict] }]}>
      <Text style={styles.badgeText}>{VERDICT_LABEL[verdict]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { width: 14, height: 14, borderRadius: 7 },
  badge: { borderRadius: 12, paddingVertical: 16, paddingHorizontal: 16 },
  badgeText: { color: 'white', fontSize: 20, fontWeight: '700' },
});
