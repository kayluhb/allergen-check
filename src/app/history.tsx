import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CheckRecord, Verdict } from '../core/types';
import { listChecks } from '../db/checks';
import { CHECK_ROW_INSET, CheckRow } from '../ui/CheckRow';
import { colors, radius, space, type, VERDICT } from '../ui/theme';
import { useRemoteRefresh } from '../useRemoteRefresh';

const FILTERS: (Verdict | 'all')[] = ['all', 'contains', 'check', 'unknown', 'clear'];

export default function History() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Verdict | 'all'>('all');
  const [checks, setChecks] = useState<CheckRecord[] | null>(null);

  const reload = useCallback(() => {
    listChecks({ query }).then(setChecks);
  }, [query]);
  useFocusEffect(reload);
  useRemoteRefresh(reload);

  const shown = checks?.filter((c) => filter === 'all' || c.verdict === filter) ?? [];
  const filtering = Boolean(query.trim()) || filter !== 'all';

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.faint} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search product or brand"
            placeholderTextColor={colors.faint}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            autoCorrect={false}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.faint} />
            </Pressable>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          {FILTERS.map((f) => {
            const on = f === filter;
            const label = f === 'all' ? 'All' : VERDICT[f].short;
            return (
              <Pressable
                key={f}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(f)}
                style={[styles.chip, on && styles.chipOn]}
              >
                {f !== 'all' ? <View style={[styles.chipDot, { backgroundColor: VERDICT[f].color }]} /> : null}
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={shown}
        keyExtractor={(c) => String(c.id)}
        renderItem={({ item, index }) => (
          <View style={[styles.item, index === 0 && styles.first, index === shown.length - 1 && styles.last]}>
            <CheckRow check={item} />
          </View>
        )}
        ItemSeparatorComponent={() => (
          <View style={styles.dividerWrap}>
            <View style={styles.divider} />
          </View>
        )}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space.xl }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          checks === null ? undefined : (
            <View style={styles.empty}>
              <Ionicons name={filtering ? 'search-outline' : 'time-outline'} size={28} color={colors.faint} />
              <Text style={[type.body, styles.emptyText]}>{filtering ? 'No checks match.' : 'No checks yet. Scan, photograph, or paste a product to start.'}</Text>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  top: { paddingTop: space.xs, gap: space.md, paddingBottom: space.md },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginHorizontal: space.lg,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    minHeight: 48,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 10 },
  chips: { gap: space.sm, paddingHorizontal: space.lg },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  chipTextOn: { color: 'white' },
  list: { paddingHorizontal: space.lg },
  item: { backgroundColor: colors.surface, overflow: 'hidden' },
  first: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  last: { borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
  dividerWrap: { backgroundColor: colors.surface },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: CHECK_ROW_INSET },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xxl, paddingHorizontal: space.xl },
  emptyText: { color: colors.muted, textAlign: 'center' },
});
