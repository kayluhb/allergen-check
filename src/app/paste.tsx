import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { checkAndSave } from '../checkAndSave';
import { Button } from '../ui/Button';
import { colors } from '../ui/theme';

export default function Paste() {
  const [ingredients, setIngredients] = useState('');
  const [productName, setProductName] = useState('');
  const [busy, setBusy] = useState(false);

  const check = async () => {
    setBusy(true);
    try {
      const id = await checkAndSave({ source: 'text', ingredientsText: ingredients, productName: productName.trim() || null });
      router.replace(`/result/${id}`);
    } catch (e) {
      Alert.alert('Check failed', (e as Error).message);
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Ingredients</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        multiline
        value={ingredients}
        onChangeText={setIngredients}
        placeholder="Aqua, Glycerin, …"
        textAlignVertical="top"
      />
      <Text style={styles.label}>Product name (optional)</Text>
      <TextInput style={styles.input} value={productName} onChangeText={setProductName} />
      <Button title="Check" onPress={check} busy={busy} disabled={!ingredients.trim()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  label: { fontWeight: '600', color: colors.text },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, fontSize: 16 },
  multiline: { minHeight: 160 },
});
