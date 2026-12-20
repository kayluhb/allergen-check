import { Ionicons } from '@expo/vector-icons';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type, type IconName } from './theme';

type GroupProps = { title?: string; action?: ReactNode; footnote?: string; dividerInset?: number; children: ReactNode };

/** A titled white panel. Direct children are separated by hairlines. */
export function Group({ title, action, footnote, dividerInset = space.lg, children }: GroupProps) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.wrap}>
      {title || action ? (
        <View style={styles.header}>
          {title ? <Text style={styles.title}>{title}</Text> : null}
          {action}
        </View>
      ) : null}
      <View style={styles.panel}>
        {items.map((child, i) => (
          <Fragment key={i}>
            {i > 0 ? <View style={[styles.divider, { marginLeft: dividerInset }]} /> : null}
            {child}
          </Fragment>
        ))}
      </View>
      {footnote ? <Text style={[type.small, styles.footnote]}>{footnote}</Text> : null}
    </View>
  );
}

type RowProps = { icon?: IconName; title: string; subtitle?: string; trailing?: ReactNode; onPress?: () => void; chevron?: boolean };

export function Row({ icon, title, subtitle, trailing, onPress, chevron = Boolean(onPress) }: RowProps) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {icon ? (
        <View style={styles.iconWrap}>
          <Ionicons name={icon} size={20} color={colors.primary} />
        </View>
      ) : null}
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={type.small}>{subtitle}</Text> : null}
      </View>
      {trailing}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.faint} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xs, minHeight: 28 },
  title: { ...type.heading },
  panel: { backgroundColor: colors.surface, borderRadius: radius.md, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  footnote: { paddingHorizontal: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 14, minHeight: 56 },
  pressed: { backgroundColor: colors.sunken },
  iconWrap: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.text },
});
