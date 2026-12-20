import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors } from './theme';

type Props = { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger'; busy?: boolean; disabled?: boolean };

const BACKGROUND = { primary: colors.primary, secondary: colors.surface, danger: '#FDECEA' };
const FOREGROUND = { primary: 'white', secondary: colors.text, danger: '#C62828' };

export function Button({ title, onPress, variant = 'primary', busy = false, disabled = false }: Props) {
  const inactive = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [styles.button, { backgroundColor: BACKGROUND[variant], opacity: inactive ? 0.5 : pressed ? 0.8 : 1 }]}
    >
      {busy ? <ActivityIndicator color={FOREGROUND[variant]} /> : <Text style={[styles.text, { color: FOREGROUND[variant] }]}>{title}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  text: { fontSize: 17, fontWeight: '600' },
});
