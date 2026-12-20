import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { checkAndSave } from '../checkAndSave';
import { createScanGate } from '../core/scanGate';
import { getCheckByBarcode } from '../db/checks';
import { cacheProduct, getCachedProduct, type CachedProduct } from '../db/products';
import { lookupBarcode, searchProductSuggestions, type ProductSuggestion } from '../services/obf';
import { Button } from '../ui/Button';
import { TextField } from '../ui/TextField';
import { colors, radius, space, type } from '../ui/theme';

const BARCODE_TYPES = ['upc_a', 'upc_e', 'ean13', 'ean8'] as const;

type NotFoundStatus = {
  kind: 'not-found';
  barcode: string;
  productName: string | null;
  brand: string | null;
  suggestions: ProductSuggestion[];
  searchedQuery: string;
};

type Status =
  | { kind: 'scanning' }
  | { kind: 'looking-up'; barcode: string }
  | NotFoundStatus
  | { kind: 'error'; message: string };

/** Local cache first (it may hold a label photo's ingredients), then Open Beauty / Food / Products Facts. */
async function findProduct(barcode: string): Promise<{ product: CachedProduct | null; note?: string }> {
  const cached = await getCachedProduct(barcode);
  if (cached?.ingredientsText.trim()) {
    const note =
      cached.source === 'photo' ? `Ingredients from your label photo on ${new Date(cached.updatedAt).toLocaleDateString()}` : undefined;
    return { product: cached, note };
  }
  const obf = await lookupBarcode(barcode);
  if (!obf.found) return { product: null };
  const product: CachedProduct = { ...obf, source: 'obf' };
  if (obf.ingredientsText.trim()) await cacheProduct(product);
  return { product };
}

export default function Scan() {
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [status, setStatus] = useState<Status>({ kind: 'scanning' });
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const gate = useRef(createScanGate());

  useFocusEffect(
    useCallback(() => {
      gate.current.release();
      setStatus({ kind: 'scanning' });
      setSearchQuery('');
      setSearching(false);
      setConfirming(false);
    }, []),
  );

  const onScanned = async ({ data }: BarcodeScanningResult) => {
    if (!gate.current.tryAcquire(data)) return;
    setStatus({ kind: 'looking-up', barcode: data });
    try {
      const existing = await getCheckByBarcode(data);
      if (existing?.id !== undefined) {
        router.replace({ pathname: '/result/[id]', params: { id: String(existing.id) } });
        return;
      }
      const { product, note } = await findProduct(data);
      if (!product?.ingredientsText.trim()) {
        const productName = product?.productName ?? null;
        const brand = product?.brand ?? null;
        const autoQuery = [brand, productName].filter(Boolean).join(' ').trim();
        const suggestions = autoQuery ? await searchProductSuggestions(autoQuery) : [];
        setSearchQuery(autoQuery);
        setStatus({
          kind: 'not-found',
          barcode: product?.barcode ?? data,
          productName,
          brand,
          suggestions,
          searchedQuery: autoQuery,
        });
        return;
      }
      const id = await checkAndSave({
        source: 'barcode',
        ingredientsText: product.ingredientsText,
        barcode: product.barcode,
        productName: product.productName,
        brand: product.brand,
      });
      router.replace({ pathname: '/result/[id]', params: note ? { id: String(id), note } : { id: String(id) } });
    } catch {
      setStatus({ kind: 'error', message: "Couldn't reach product databases. Check your connection and try again, or photograph the label." });
    }
  };

  const onSearchByName = async () => {
    if (status.kind !== 'not-found' || !searchQuery.trim() || searching) return;
    const query = searchQuery.trim();
    setSearching(true);
    try {
      const suggestions = await searchProductSuggestions(query);
      setStatus((prev) => (prev.kind === 'not-found' ? { ...prev, suggestions, searchedQuery: query } : prev));
    } finally {
      setSearching(false);
    }
  };

  const onConfirmSuggestion = async (suggestion: ProductSuggestion) => {
    if (status.kind !== 'not-found' || confirming) return;
    setConfirming(true);
    try {
      const id = await checkAndSave({
        source: 'barcode',
        ingredientsText: suggestion.ingredientsText,
        barcode: status.barcode,
        productName: suggestion.productName,
        brand: suggestion.brand,
      });
      const note = `Matched from a similar listing (${suggestion.productName}) — check against your label.`;
      router.replace({ pathname: '/result/[id]', params: { id: String(id), note } });
    } finally {
      setConfirming(false);
    }
  };

  const rescan = () => {
    gate.current.release();
    setStatus({ kind: 'scanning' });
    setSearchQuery('');
  };

  if (!permission) return <ActivityIndicator style={styles.loading} color="white" />;
  if (!permission.granted) {
    return (
      <View style={[styles.permission, { paddingBottom: insets.bottom + space.xl }]}>
        <StatusBar style="light" />
        <Ionicons name="camera-outline" size={40} color="white" />
        <Text style={styles.permissionTitle}>Allow the camera to scan barcodes</Text>
        <Text style={styles.permissionText}>
          {permission.canAskAgain
            ? 'The camera is only used while this screen is open.'
            : 'Camera access is turned off for Allergen Check. Turn it on in your phone settings.'}
        </Text>
        <View style={styles.permissionActions}>
          {permission.canAskAgain ? (
            <Button title="Allow camera" icon="camera" onPress={requestPermission} />
          ) : (
            <Button title="Open phone settings" icon="settings-outline" onPress={() => Linking.openSettings()} />
          )}
          <Button title="Paste ingredients instead" variant="secondary" onPress={() => router.replace('/paste')} />
        </View>
      </View>
    );
  }

  const scanning = status.kind === 'scanning';

  return (
    <KeyboardAvoidingView style={styles.container} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <StatusBar style="light" />
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={scanning ? onScanned : undefined}
      />
      <View style={styles.viewfinderArea} pointerEvents="none">
        <View style={[styles.viewfinder, !scanning && styles.viewfinderBusy]}>
          <View style={[styles.corner, styles.tl]} />
          <View style={[styles.corner, styles.tr]} />
          <View style={[styles.corner, styles.bl]} />
          <View style={[styles.corner, styles.br]} />
        </View>
      </View>

      <View style={[styles.panel, { paddingBottom: insets.bottom + space.lg }]}>
        {status.kind === 'scanning' ? (
          <View style={styles.statusRow}>
            <Ionicons name="scan-outline" size={22} color={colors.primary} />
            <Text style={[type.body, styles.flex]}>Line up the barcode inside the frame.</Text>
          </View>
        ) : null}

        {status.kind === 'looking-up' ? (
          <View style={styles.statusRow}>
            <ActivityIndicator color={colors.primary} />
            <View style={styles.flex}>
              <Text style={type.heading}>Checking ingredients…</Text>
              <Text style={type.small}>Barcode {status.barcode}</Text>
            </View>
          </View>
        ) : null}

        {status.kind === 'not-found' ? (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <View style={styles.copy}>
              <Text style={type.heading}>
                {status.suggestions.length > 0
                  ? 'Is one of these your product?'
                  : status.productName
                    ? `No ingredient list for ${status.productName}`
                    : 'Exact barcode not found'}
              </Text>
              <Text style={[type.body, styles.muted]}>
                {status.suggestions.length > 0
                  ? "We didn't have exact ingredients for this barcode. Confirm a match below, or photograph the label."
                  : 'Search by product name to check similar listings, or photograph the label so the app remembers this barcode.'}
              </Text>
            </View>

            {status.suggestions.length > 0 ? (
              <View style={styles.suggestionList}>
                {status.suggestions.map((item) => {
                  const meta = [item.brand, item.quantity].filter(Boolean).join(' · ');
                  return (
                    <Pressable
                      key={item.barcode}
                      disabled={confirming}
                      onPress={() => onConfirmSuggestion(item)}
                      style={({ pressed }) => [styles.suggestionCard, pressed && styles.suggestionCardPressed]}
                    >
                      <View style={styles.suggestionHeader}>
                        <Text style={[type.label, styles.flex]} numberOfLines={2}>
                          {item.productName}
                        </Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                      </View>
                      {meta ? (
                        <Text style={type.small} numberOfLines={1}>
                          {meta}
                        </Text>
                      ) : null}
                      <Text style={styles.ingredientPreview} numberOfLines={2}>
                        {item.ingredientsText}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : status.searchedQuery ? (
              <Text style={[type.small, styles.noMatches]}>No similar listings with ingredients found for “{status.searchedQuery}”.</Text>
            ) : null}

            <View style={styles.searchRow}>
              <View style={styles.flex}>
                <TextField
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search by brand or product name"
                  returnKeyType="search"
                  onSubmitEditing={onSearchByName}
                />
              </View>
              <Button title="Search" variant="secondary" compact busy={searching} disabled={!searchQuery.trim()} onPress={onSearchByName} />
            </View>

            <Button
              title="Photograph label"
              icon="camera"
              onPress={() =>
                router.push({
                  pathname: '/photo',
                  params: { barcode: status.barcode, productName: status.productName ?? '', brand: status.brand ?? '' },
                })
              }
            />
            <Button title="Scan another" variant="ghost" onPress={rescan} />
          </ScrollView>
        ) : null}

        {status.kind === 'error' ? (
          <>
            <View style={styles.copy}>
              <Text style={type.heading}>Lookup failed</Text>
              <Text style={[type.body, styles.muted]}>{status.message}</Text>
            </View>
            <Button title="Try again" icon="refresh" onPress={rescan} />
            <Button title="Photograph label" variant="ghost" onPress={() => router.push('/photo')} />
          </>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const CORNER = 28;
const EDGE = 4;

const styles = StyleSheet.create({
  loading: { marginTop: 48 },
  flex: { flex: 1 },
  muted: { color: colors.muted },
  container: { flex: 1, backgroundColor: 'black' },
  viewfinderArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  viewfinder: { width: '78%', aspectRatio: 1.6 },
  viewfinderBusy: { opacity: 0.35 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: 'white' },
  tl: { top: 0, left: 0, borderTopWidth: EDGE, borderLeftWidth: EDGE, borderTopLeftRadius: 12 },
  tr: { top: 0, right: 0, borderTopWidth: EDGE, borderRightWidth: EDGE, borderTopRightRadius: 12 },
  bl: { bottom: 0, left: 0, borderBottomWidth: EDGE, borderLeftWidth: EDGE, borderBottomLeftRadius: 12 },
  br: { bottom: 0, right: 0, borderBottomWidth: EDGE, borderRightWidth: EDGE, borderBottomRightRadius: 12 },
  panel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    gap: space.sm,
    maxHeight: '75%',
  },
  scroll: { flexGrow: 0 },
  scrollContent: { gap: space.sm },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  copy: { gap: space.xs, marginBottom: space.xs },
  suggestionList: { gap: space.sm, marginBottom: space.xs },
  suggestionCard: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    gap: 4,
  },
  suggestionCardPressed: { backgroundColor: colors.primaryTint, borderColor: colors.primary },
  suggestionHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  ingredientPreview: { fontSize: 12, lineHeight: 16, color: colors.faint },
  noMatches: { marginBottom: space.xs },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.xs },
  permission: { flex: 1, backgroundColor: 'black', padding: space.xl, justifyContent: 'center', gap: space.md },
  permissionTitle: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: 'white' },
  permissionText: { fontSize: 16, lineHeight: 23, color: 'rgba(255,255,255,0.75)' },
  permissionActions: { gap: space.sm, marginTop: space.lg },
});
