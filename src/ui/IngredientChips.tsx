import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from './theme';

type Props = { items: string[]; onRemove: (index: number) => void };

export function IngredientChips({ items, onRemove }: Props) {
  if (items.length === 0) return null;
  return (
    <View style={styles.field}>
      <Text style={type.label}>{"Tap anything that isn't an ingredient to remove it"}</Text>
      <View style={styles.chips}>
        {items.map((item, i) => (
          <Pressable
            key={`${i}-${item}`}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${item}`}
            onPress={() => onRemove(i)}
            style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
          >
            <Text style={styles.chipText}>{item}</Text>
            <Ionicons name="close" size={16} color={colors.muted} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    maxWidth: '100%',
    paddingVertical: 6,
    paddingLeft: space.md,
    paddingRight: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.dangerTint, borderColor: colors.danger },
  chipText: { fontSize: 15, lineHeight: 20, color: colors.text, flexShrink: 1 },
});
