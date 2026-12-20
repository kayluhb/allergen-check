import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CheckRecord } from '../core/types';
import { listChecks } from '../db/checks';
import { listTerms } from '../db/terms';
import { CHECK_ROW_INSET, CheckRow } from '../ui/CheckRow';
import { useRemoteRefresh } from '../useRemoteRefresh';
import { Group } from '../ui/Group';
import { colors, radius, space, type, type IconName } from '../ui/theme';

const RECENT_COUNT = 5;

function SmallAction({ icon, title, subtitle, onPress }: { icon: IconName; title: string; subtitle: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.small, pressed && styles.smallPressed]}>
      <Ionicons name={icon} size={26} color={colors.primary} />
      <View style={styles.smallCopy}>
        <Text style={styles.smallTitle}>{title}</Text>
        <Text style={type.small}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const [recent, setRecent] = useState<CheckRecord[] | null>(null);
  const [hasAllergens, setHasAllergens] = useState(true);

  const reload = useCallback(() => {
    listChecks({ limit: RECENT_COUNT }).then(setRecent);
    listTerms().then((terms) => setHasAllergens(terms.length > 0));
  }, []);
  useFocusEffect(reload);
  useRemoteRefresh(reload);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.xxl }]}
    >
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={type.display}>Allergen Check</Text>
          <Text style={[type.body, styles.tagline]}>Check a product against your allergens.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          hitSlop={8}
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [styles.iconButton, pressed && styles.smallPressed]}
        >
          <Ionicons name="settings-outline" size={22} color={colors.text} />
        </Pressable>
      </View>

      {!hasAllergens ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/allergens')}
          style={({ pressed }) => [styles.setup, pressed && styles.smallPressed]}
        >
          <Ionicons name="list-outline" size={26} color={colors.primary} />
          <View style={styles.scanCopy}>
            <Text style={styles.setupTitle}>Choose your allergens</Text>
            <Text style={[type.body, styles.tagline]}>Add yours from the library so checks know what to look for.</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.faint} />
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/scan')}
        style={({ pressed }) => [styles.scan, pressed && { backgroundColor: colors.primaryPressed }]}
      >
        <View style={styles.scanIcon}>
          <Ionicons name="barcode-outline" size={34} color="white" />
        </View>
        <View style={styles.scanCopy}>
          <Text style={styles.scanTitle}>Scan a barcode</Text>
          <Text style={styles.scanSubtitle}>Look up the product and check its ingredients.</Text>
        </View>
        <Ionicons name="chevron-forward" size={22} color="rgba(255,255,255,0.7)" />
      </Pressable>

      <View style={styles.smallRow}>
        <SmallAction icon="camera-outline" title="Photograph label" subtitle="For products without a barcode match" onPress={() => router.push('/photo')} />
        <SmallAction icon="clipboard-outline" title="Paste ingredients" subtitle="From a website or a note" onPress={() => router.push('/paste')} />
      </View>

      {recent === null ? null : recent.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="time-outline" size={28} color={colors.faint} />
          <Text style={[type.body, styles.emptyText]}>Products you check will show up here. Scanning one again opens it without checking it twice.</Text>
        </View>
      ) : (
        <Group
          title="Your products"
          dividerInset={CHECK_ROW_INSET}
          action={
            <Text accessibilityRole="link" style={styles.seeAll} onPress={() => router.push('/history')}>
              See all
            </Text>
          }
        >
          {recent.map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </Group>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: space.lg, gap: space.lg },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, marginBottom: space.sm },
  headerCopy: { flex: 1, gap: space.xs },
  tagline: { color: colors.muted },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  scan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: space.xl,
    paddingHorizontal: space.xl,
  },
  scanIcon: { width: 60, height: 60, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  scanCopy: { flex: 1, gap: 4 },
  scanTitle: { fontSize: 21, lineHeight: 26, fontWeight: '800', color: 'white' },
  scanSubtitle: { fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.8)' },
  smallRow: { flexDirection: 'row', gap: space.md },
  small: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: space.lg, gap: space.md },
  smallPressed: { backgroundColor: colors.sunken },
  setup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primaryTint,
  },
  setupTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  smallCopy: { gap: 2 },
  smallTitle: { fontSize: 16, lineHeight: 21, fontWeight: '700', color: colors.text },
  seeAll: { color: colors.primary, fontSize: 15, fontWeight: '700', paddingVertical: 4 },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl, paddingHorizontal: space.xl, marginTop: space.sm },
  emptyText: { color: colors.muted, textAlign: 'center' },
});
