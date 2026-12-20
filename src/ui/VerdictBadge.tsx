import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Verdict } from '../core/types';
import { radius, space, VERDICT } from './theme';

/** A small colour-and-word tag, so the verdict never relies on colour alone. */
export function VerdictPill({ verdict }: { verdict: Verdict }) {
  const v = VERDICT[verdict];
  return (
    <View style={[styles.pill, { backgroundColor: v.tint }]} accessibilityLabel={v.label}>
      <Ionicons name={v.icon} size={14} color={v.color} />
      <Text style={[styles.pillText, { color: v.color }]}>{v.short}</Text>
    </View>
  );
}

/** The top of the result screen: the verdict, what it means, and room for a follow-up action. */
export function VerdictHero({ verdict, children }: { verdict: Verdict; children?: ReactNode }) {
  const v = VERDICT[verdict];
  return (
    <View style={[styles.hero, { backgroundColor: v.tint }]} accessibilityRole="summary">
      <View style={[styles.iconDisc, { backgroundColor: v.color }]}>
        <Ionicons name={v.icon} size={34} color="white" />
      </View>
      <Text style={[styles.heroLabel, { color: v.color }]}>{v.label}</Text>
      <Text style={styles.heroExplain}>{v.explain}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, paddingVertical: 4, paddingLeft: 7, paddingRight: 10 },
  pillText: { fontSize: 12, fontWeight: '700' },
  hero: { borderRadius: radius.lg, padding: space.xl, gap: space.sm },
  iconDisc: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  heroLabel: { fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.4 },
  heroExplain: { fontSize: 16, lineHeight: 23, color: '#2B3045' },
});
