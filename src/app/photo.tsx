import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { extractTextFromImage, isSupported as onDeviceOcrSupported } from 'expo-text-extractor';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Linking, StyleSheet, Text, View } from 'react-native';

import { checkAndSave } from '../checkAndSave';
import { splitIngredients } from '../core/normalize';
import { ocrBlocksToText, removeIngredient, trimToIngredients } from '../core/ocrText';
import { cacheProduct } from '../db/products';
import { getModel } from '../db/settings';
import { getApiKey } from '../secure';
import { extractLabel } from '../services/gemini';
import { discardLabelPhoto, prepareLabelPhoto, type CropRect } from '../services/labelPhoto';
import { Button } from '../ui/Button';
import { ImageCropper } from '../ui/ImageCropper';
import { IngredientChips } from '../ui/IngredientChips';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';
import { colors, radius, space, type } from '../ui/theme';

type Params = { barcode?: string; productName?: string; brand?: string };

type Reader = 'phone' | 'gemini';
type LabelPhoto = { path: string; base64: string };
type PickedAsset = { uri: string; width: number; height: number };

type Stage =
  | { kind: 'pick' }
  | { kind: 'crop'; asset: PickedAsset }
  | ({ kind: 'reading'; by: Reader } & LabelPhoto)
  | ({ kind: 'illegible' } & LabelPhoto)
  | ({ kind: 'failed'; message: string } & LabelPhoto)
  | ({ kind: 'review'; by: Reader } & LabelPhoto);

const READER_NOTE: Record<Reader, string> = {
  phone: 'Read on your phone. Compare this with the label and fix anything that was misread.',
  gemini: 'Read by Gemini. Compare this with the label and fix anything that was misread.',
};

type Problem = { title: string; message: string; openSettings?: boolean };

// Cropping is handled in-app via ImageCropper so handles stay inset from the screen edges.
const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: false, quality: 1 };

const TIPS = ['Crop to just the ingredient list', 'Fill the frame and keep it sharp', 'Tilt away from glare on shiny packaging'];

export default function Photo() {
  const params = useLocalSearchParams<Params>();
  const barcode = params.barcode || null;
  const [hasKey, setHasKey] = useState(false);
  const [stage, setStage] = useState<Stage>({ kind: 'pick' });
  const [problem, setProblem] = useState<Problem | null>(null);
  const [ingredients, setIngredientsState] = useState('');
  const [undo, setUndo] = useState<{ removed: string; text: string } | null>(null);
  const [productName, setProductName] = useState(params.productName ?? '');
  const [brand, setBrand] = useState(params.brand ?? '');
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getApiKey().then((k) => setHasKey(Boolean(k)));
    }, []),
  );

  const setIngredients = (text: string) => {
    setUndo(null);
    setIngredientsState(text);
  };

  const removeChip = (index: number) => {
    setUndo({ removed: splitIngredients(ingredients)[index], text: ingredients });
    setIngredientsState(removeIngredient(ingredients, index));
  };

  const undoRemove = () => {
    if (!undo) return;
    setIngredientsState(undo.text);
    setUndo(null);
  };

  const readWithGemini = async ({ path, base64 }: LabelPhoto) => {
    const photo = { path, base64 };
    setProblem(null);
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
  const readOnPhone = async ({ path, base64 }: LabelPhoto) => {
    const photo = { path, base64 };
    if (!onDeviceOcrSupported) return readWithGemini(photo);
    setProblem(null);
    setStage({ kind: 'reading', by: 'phone', ...photo });
    try {
      const text = ocrBlocksToText(await extractTextFromImage(photo.path));
      if (!text) return hasKey ? readWithGemini(photo) : setStage({ kind: 'illegible', ...photo });
      setIngredients(trimToIngredients(text));
      setStage({ kind: 'review', by: 'phone', ...photo });
    } catch {
      return hasKey ? readWithGemini(photo) : setStage({ kind: 'illegible', ...photo });
    }
  };

  const pick = async (fromCamera: boolean) => {
    setProblem(null);
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        return setProblem({
          title: 'Camera access is off',
          message: perm.canAskAgain ? 'Allow camera access to photograph labels.' : 'Turn on camera access for Allergen Check in your phone settings.',
          openSettings: !perm.canAskAgain,
        });
      }
    }
    const result = fromCamera ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS) : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
    if (result.canceled || !result.assets[0]) return;
    if ('path' in stage) discardLabelPhoto(stage.path);
    setStage({ kind: 'crop', asset: result.assets[0] });
  };

  const confirmCrop = async (crop: CropRect) => {
    if (stage.kind !== 'crop') return;
    try {
      const photo = await prepareLabelPhoto(stage.asset, crop);
      await readOnPhone(photo);
    } catch (e) {
      setStage({ kind: 'pick' });
      setProblem({ title: "Couldn't use that photo", message: (e as Error).message });
    }
  };

  const check = async () => {
    if (stage.kind !== 'review') return;
    setBusy(true);
    setProblem(null);
    try {
      const fields = { productName: productName.trim() || null, brand: brand.trim() || null, ingredientsText: ingredients };
      if (barcode) await cacheProduct({ barcode, ...fields, source: 'photo' });
      const id = await checkAndSave({ source: 'photo', barcode, photoPath: stage.path, ...fields });
      router.replace(`/result/${id}`);
    } catch (e) {
      setProblem({ title: "Couldn't run the check", message: (e as Error).message });
      setBusy(false);
    }
  };

  const retake = () => {
    if ('path' in stage) discardLabelPhoto(stage.path);
    setStage({ kind: 'pick' });
  };

  const pickButtons = (
    <>
      <Button title="Take photo" icon="camera" onPress={() => pick(true)} />
      <Button title="Choose from gallery" icon="images-outline" variant="secondary" onPress={() => pick(false)} />
    </>
  );

  const footer =
    stage.kind === 'review' ? (
      <>
        <Button title="Check ingredients" icon="shield-checkmark-outline" onPress={check} busy={busy} disabled={!ingredients.trim()} />
        {stage.by === 'phone' && hasKey ? (
          <Button title="Read with Gemini instead" variant="secondary" onPress={() => readWithGemini(stage)} />
        ) : null}
        <Button title="Retake photo" variant="ghost" onPress={retake} />
      </>
    ) : stage.kind === 'failed' ? (
      <>
        <Button title="Try again" icon="refresh" onPress={() => readWithGemini(stage)} />
        <Button title="Take a new photo" variant="secondary" onPress={() => pick(true)} />
      </>
    ) : stage.kind === 'reading' ? null : stage.kind === 'illegible' && hasKey ? (
      <>
        {pickButtons}
        <Button title="Try Gemini" variant="ghost" onPress={() => readWithGemini(stage)} />
      </>
    ) : (
      pickButtons
    );

  if (stage.kind === 'crop') {
    return <ImageCropper asset={stage.asset} onConfirm={confirmCrop} onCancel={() => setStage({ kind: 'pick' })} />;
  }

  return (
    <Screen footer={footer}>
      {barcode ? (
        <Notice title={`Barcode ${barcode}`}>
          {"These ingredients will be saved for this barcode, so scanning it next time won't need a photo."}
        </Notice>
      ) : null}

      {problem ? (
        <Notice tone="error" title={problem.title}>
          <Text style={[type.body, styles.noticeText]}>{problem.message}</Text>
          {problem.openSettings ? (
            <Text accessibilityRole="link" style={styles.link} onPress={() => Linking.openSettings()}>
              Open phone settings
            </Text>
          ) : null}
        </Notice>
      ) : null}

      {'path' in stage ? (
        <View style={styles.previewWrap}>
          <Image source={{ uri: stage.path }} style={[styles.preview, stage.kind === 'review' && styles.previewSmall]} resizeMode="contain" />
          {stage.kind === 'reading' ? (
            <View style={styles.readingOverlay}>
              <ActivityIndicator color="white" size="large" />
              <Text style={styles.readingText}>{stage.by === 'phone' ? 'Reading the label…' : 'Asking Gemini to read the label…'}</Text>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.placeholder}>
          <Ionicons name="document-text-outline" size={40} color={colors.primary} />
          <Text style={[type.title, styles.center]}>Photograph the ingredient list</Text>
          <View style={styles.tips}>
            {TIPS.map((tip) => (
              <View key={tip} style={styles.tip}>
                <Ionicons name="checkmark" size={18} color={colors.primary} />
                <Text style={[type.body, styles.tipText]}>{tip}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {stage.kind === 'illegible' ? (
        <Notice tone="error" title="Couldn't read the whole list">
          Try a closer, sharper photo with the ingredient list filling the crop.
        </Notice>
      ) : null}

      {stage.kind === 'failed' ? (
        <Notice tone="error" title="Reading the label failed">
          {stage.message}
        </Notice>
      ) : null}

      {stage.kind === 'review' ? (
        <>
          <Notice>{READER_NOTE[stage.by]}</Notice>
          <IngredientChips items={splitIngredients(ingredients)} onRemove={removeChip} />
          {undo ? (
            <View style={styles.undoRow}>
              <Text style={[type.small, styles.flex]} numberOfLines={1}>
                Removed “{undo.removed}”
              </Text>
              <Text accessibilityRole="button" style={styles.undoLink} onPress={undoRemove}>
                Undo
              </Text>
            </View>
          ) : null}
          <TextField
            label="Ingredients"
            hint="Edit here to fix misread words or trim text inside an ingredient."
            multiline
            minHeight={180}
            value={ingredients}
            onChangeText={setIngredients}
          />
          <TextField label="Product name" value={productName} onChangeText={setProductName} placeholder="Optional" autoCapitalize="words" />
          <TextField label="Brand" value={brand} onChangeText={setBrand} placeholder="Optional" autoCapitalize="words" returnKeyType="done" />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 48 },
  muted: { color: colors.muted },
  center: { textAlign: 'center' },
  intro: { gap: space.md, paddingTop: space.xl },
  noticeText: { fontSize: 15, lineHeight: 21 },
  link: { color: colors.primary, fontWeight: '700', fontSize: 15, paddingTop: space.sm },
  flex: { flex: 1 },
  undoRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  undoLink: { color: colors.primary, fontWeight: '700', fontSize: 15, paddingVertical: space.xs },
  placeholder: {
    alignItems: 'center',
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C4C9DA',
    backgroundColor: colors.surface,
  },
  tips: { alignSelf: 'stretch', gap: space.sm, marginTop: space.xs },
  tip: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  tipText: { flex: 1, fontSize: 15, lineHeight: 21 },
  previewWrap: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.text },
  preview: { width: '100%', height: 280 },
  previewSmall: { height: 160 },
  readingOverlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(22, 27, 46, 0.55)', alignItems: 'center', justifyContent: 'center', gap: space.md },
  readingText: { color: 'white', fontSize: 16, fontWeight: '600' },
});
