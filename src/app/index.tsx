import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { CheckRecord } from '../core/types';
import { listChecks } from '../db/checks';
import { listTerms } from '../db/terms';
import { Button } from '../ui/Button';
import { CheckRow } from '../ui/CheckRow';
import { colors } from '../ui/theme';

const RECENT_COUNT = 5;

export default function Home() {
  const [recent, setRecent] = useState<CheckRecord[]>([]);
  const [hasAllergens, setHasAllergens] = useState(true);

  useFocusEffect(
    useCallback(() => {
      listChecks({ limit: RECENT_COUNT }).then(setRecent);
      listTerms().then((terms) => setHasAllergens(terms.length > 0));
    }, []),
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {!hasAllergens ? (
        <View style={styles.setup}>
          <Text style={styles.setupText}>Add your allergens first, so checks know what to look for.</Text>
          <Button title="Choose allergens" onPress={() => router.push('/allergens')} />
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button title="Scan barcode" onPress={() => router.push('/scan')} />
        <Button title="Photograph label" onPress={() => router.push('/photo')} />
        <Button title="Paste ingredients" onPress={() => router.push('/paste')} />
      </View>

      <Text style={styles.heading}>Recent</Text>
      {recent.length === 0 ? <Text style={styles.muted}>No checks yet.</Text> : recent.map((c) => <CheckRow key={c.id} check={c} />)}

      <View style={styles.links}>
        <Link href="/history" style={styles.link}>
          All history →
        </Link>
        <Link href="/settings" style={styles.link}>
          Settings
        </Link>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  actions: { gap: 12, marginBottom: 16 },
  setup: { gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.surface, marginBottom: 8 },
  setupText: { fontSize: 16, color: colors.text },
  heading: { fontSize: 18, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  link: { color: colors.primary, fontSize: 16, paddingVertical: 8 },
});
