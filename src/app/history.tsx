import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';

import type { CheckRecord } from '../core/types';
import { listChecks } from '../db/checks';
import { CheckRow } from '../ui/CheckRow';
import { colors } from '../ui/theme';

export default function History() {
  const [query, setQuery] = useState('');
  const [checks, setChecks] = useState<CheckRecord[]>([]);

  useFocusEffect(
    useCallback(() => {
      listChecks({ query }).then(setChecks);
    }, [query]),
  );

  return (
    <View style={styles.container}>
      <TextInput style={styles.search} placeholder="Search product or brand" value={query} onChangeText={setQuery} />
      <FlatList
        data={checks}
        keyExtractor={(c) => String(c.id)}
        renderItem={({ item }) => <CheckRow check={item} />}
        ListEmptyComponent={<Text style={styles.muted}>{query ? 'No matching checks.' : 'No checks yet.'}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 8 },
  search: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, fontSize: 16 },
  muted: { color: colors.muted, marginTop: 12 },
});
