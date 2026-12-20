import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type, type IconName } from './theme';

type Tone = 'error' | 'info';

const TONE: Record<Tone, { bg: string; fg: string; icon: IconName }> = {
  error: { bg: colors.dangerTint, fg: colors.danger, icon: 'warning' },
  info: { bg: colors.primaryTint, fg: colors.primary, icon: 'information-circle' },
};

/** An inline message for failures and guidance, shown in place instead of a pop-up. */
export function Notice({ tone = 'info', title, children }: { tone?: Tone; title?: string; children?: ReactNode }) {
  const t = TONE[tone];
  return (
    <View style={[styles.notice, { backgroundColor: t.bg }]} accessibilityRole={tone === 'error' ? 'alert' : undefined}>
      <Ionicons name={t.icon} size={20} color={t.fg} style={styles.icon} />
      <View style={styles.body}>
        {title ? <Text style={[type.label, { color: t.fg }]}>{title}</Text> : null}
        {typeof children === 'string' ? <Text style={[type.body, styles.text]}>{children}</Text> : children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', gap: space.md, padding: space.lg, borderRadius: radius.md },
  icon: { marginTop: 1 },
  body: { flex: 1, gap: 2 },
  text: { fontSize: 15, lineHeight: 21 },
});
