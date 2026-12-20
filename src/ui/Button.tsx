import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors, radius, type IconName } from './theme';

type Variant = 'primary' | 'secondary' | 'tonal' | 'danger' | 'ghost';

type Props = {
  title: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  compact?: boolean;
};

const BACKGROUND: Record<Variant, string> = {
  primary: colors.primary,
  secondary: colors.surface,
  tonal: colors.primaryTint,
  danger: colors.dangerTint,
  ghost: 'transparent',
};
const PRESSED: Record<Variant, string> = {
  primary: colors.primaryPressed,
  secondary: colors.sunken,
  tonal: '#D6DAF2',
  danger: '#F6D5D1',
  ghost: colors.sunken,
};
const FOREGROUND: Record<Variant, string> = {
  primary: 'white',
  secondary: colors.text,
  tonal: colors.primary,
  danger: colors.danger,
  ghost: colors.primary,
};

export function Button({ title, onPress, variant = 'primary', icon, busy = false, disabled = false, compact = false }: Props) {
  const inactive = busy || disabled;
  const fg = FOREGROUND[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.button,
        compact && styles.compact,
        variant === 'secondary' && styles.outlined,
        { backgroundColor: pressed ? PRESSED[variant] : BACKGROUND[variant], opacity: disabled && !busy ? 0.45 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={compact ? 18 : 20} color={fg} /> : null}
          <Text style={[styles.text, compact && styles.compactText, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: radius.md,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  compact: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius.sm + 2 },
  outlined: { borderWidth: 1, borderColor: colors.border },
  text: { fontSize: 16, fontWeight: '700' },
  compactText: { fontSize: 14 },
});
