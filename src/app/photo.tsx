import * as ImagePicker from 'expo-image-picker';
import { extractTextFromImage, isSupported as onDeviceOcrSupported } from 'expo-text-extractor';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { checkAndSave } from '../checkAndSave';
import { ocrBlocksToText } from '../core/ocrText';
import { cacheProduct } from '../db/products';
import { getModel } from '../db/settings';
import { getApiKey } from '../secure';
import { extractLabel } from '../services/gemini';
import { discardLabelPhoto, prepareLabelPhoto } from '../services/labelPhoto';
import { Button } from '../ui/Button';
import { colors } from '../ui/theme';

type Params = { barcode?: string; productName?: string; brand?: string };

type Reader = 'phone' | 'gemini';
type Photo = { path: string; base64: string };

type Stage =
  | { kind: 'pick' }
  | ({ kind: 'reading'; by: Reader } & Photo)
  | ({ kind: 'illegible' } & Photo)
  | ({ kind: 'failed'; message: string } & Photo)
  | ({ kind: 'review'; by: Reader } & Photo);

const READER_NOTE: Record<Reader, string> = {
  phone: 'Read on your phone. Check it against the label.',
  gemini: 'Read by Gemini. Check it against the label.',
};

// allowsEditing opens Android's crop screen so only the ingredient list is sent: less noise, smaller upload.
const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, quality: 1 };

export default function Photo() {
  const params = useLocalSearchParams<Params>();
  const barcode = params.barcode || null;
  const [hasKey, setHasKey] = useState(false);
  const [stage, setStage] = useState<Stage>({ kind: 'pick' });
  const [ingredients, setIngredients] = useState('');
  const [productName, setProductName] = useState(params.productName ?? '');
  const [brand, setBrand] = useState(params.brand ?? '');
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getApiKey().then((k) => setHasKey(Boolean(k)));
    }, []),
  );

  const readWithGemini = async ({ path, base64 }: Photo) => {
    const photo = { path, base64 };
    setStage({ kind: 'reading', by: 'gemini', ...photo });
    try {
      const apiKey = await getApiKey();
      if (!apiKey) return setStage({ kind: 'illegible', ...photo });
      const label = await extractLabel(photo.base64, { apiKey, model: await getModel() });
      if (!label.legible) return setStage({ kind: 'illegible', ...photo });
      setIngredients(label.ingredientsText);
      if (!productName && label.productName) setProductName(label.productName);
      if (!brand && label.brand) setBrand(label.brand);
      setStage({ kind: 'review', by: 'gemini', ...photo });
    } catch (e) {
      setStage({ kind: 'failed', message: (e as Error).message, ...photo });
    }
  };

  /** On-device ML Kit first: free, offline, no rate limits. Gemini only when the phone finds no text. */
  const readOnPhone = async ({ path, base64 }: Photo) => {
    const photo = { path, base64 };
    if (!onDeviceOcrSupported) return readWithGemini(photo);
    setStage({ kind: 'reading', by: 'phone', ...photo });
    try {
      const text = ocrBlocksToText(await extractTextFromImage(photo.path));
      if (!text) return hasKey ? readWithGemini(photo) : setStage({ kind: 'illegible', ...photo });
      setIngredients(text);
      setStage({ kind: 'review', by: 'phone', ...photo });
    } catch {
      return hasKey ? readWithGemini(photo) : setStage({ kind: 'illegible', ...photo });
    }
  };

  const pick = async (fromCamera: boolean) => {
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert('Camera permission needed', 'Allow camera access to photograph labels.');
    }
    const result = fromCamera ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS) : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
    if (result.canceled || !result.assets[0]) return;
    if ('path' in stage) discardLabelPhoto(stage.path);
    try {
      const photo = await prepareLabelPhoto(result.assets[0]);
      await readOnPhone(photo);
    } catch (e) {
      Alert.alert("Couldn't use that photo", (e as Error).message);
    }
  };

  const check = async () => {
    if (stage.kind !== 'review') return;
    setBusy(true);
    try {
      const fields = { productName: productName.trim() || null, brand: brand.trim() || null, ingredientsText: ingredients };
      if (barcode) await cacheProduct({ barcode, ...fields, source: 'photo' });
      const id = await checkAndSave({ source: 'photo', barcode, photoPath: stage.path, ...fields });
      router.replace(`/result/${id}`);
    } catch (e) {
      Alert.alert('Check failed', (e as Error).message);
      setBusy(false);
    }
  };

  const pickButtons = (
    <>
      <Button title="Take photo" onPress={() => pick(true)} />
      <Button title="Choose photo" variant="secondary" onPress={() => pick(false)} />
    </>
  );

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {barcode ? <Text style={styles.muted}>For barcode {barcode}</Text> : null}
      {'path' in stage ? <Image source={{ uri: stage.path }} style={styles.preview} resizeMode="contain" /> : null}

      {stage.kind === 'pick' ? (
        <>
          <Text style={styles.message}>Photograph the ingredient list, then crop to just the ingredients. Keep it sharp.</Text>
          {pickButtons}
        </>
      ) : null}

      {stage.kind === 'reading' ? (
        <>
          <ActivityIndicator />
          <Text style={styles.message}>{stage.by === 'phone' ? 'Reading the label…' : 'Asking Gemini to read the label…'}</Text>
        </>
      ) : null}

      {stage.kind === 'illegible' ? (
        <>
          <Text style={styles.message}>Couldn't read the whole ingredient list. Try a closer, sharper photo.</Text>
          {pickButtons}
          {hasKey ? <Button title="Try Gemini" variant="secondary" onPress={() => readWithGemini(stage)} /> : null}
        </>
      ) : null}

      {stage.kind === 'failed' ? (
        <>
          <Text style={styles.message}>{stage.message}</Text>
          <Button title="Retry" onPress={() => readWithGemini(stage)} />
          {pickButtons}
        </>
      ) : null}

      {stage.kind === 'review' ? (
        <>
          <Text style={styles.muted}>{READER_NOTE[stage.by]}</Text>
          <Text style={styles.label}>Ingredients (fix anything misread)</Text>
          <TextInput style={[styles.input, styles.multiline]} multiline value={ingredients} onChangeText={setIngredients} textAlignVertical="top" />
          <Text style={styles.label}>Product name</Text>
          <TextInput style={styles.input} value={productName} onChangeText={setProductName} />
          <Text style={styles.label}>Brand</Text>
          <TextInput style={styles.input} value={brand} onChangeText={setBrand} />
          <Button title="Check" onPress={check} busy={busy} />
          {stage.by === 'phone' && hasKey ? (
            <Button title="Read with Gemini instead" variant="secondary" onPress={() => readWithGemini(stage)} />
          ) : null}
          <Button
            title="Retake"
            variant="secondary"
            onPress={() => {
              discardLabelPhoto(stage.path);
              setStage({ kind: 'pick' });
            }}
          />
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10 },
  message: { fontSize: 16, color: colors.text },
  muted: { color: colors.muted },
  preview: { width: '100%', height: 220, backgroundColor: colors.surface, borderRadius: 8 },
  label: { fontWeight: '600', color: colors.text },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, fontSize: 16 },
  multiline: { minHeight: 160 },
});
