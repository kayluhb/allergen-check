import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { checkAndSave } from '../checkAndSave';
import { createScanGate } from '../core/scanGate';
import { cacheProduct, getCachedProduct, type CachedProduct } from '../db/products';
import { lookupBarcode } from '../services/obf';
import { Button } from '../ui/Button';
import { colors } from '../ui/theme';

const BARCODE_TYPES = ['upc_a', 'upc_e', 'ean13', 'ean8'] as const;

type Status =
  | { kind: 'scanning' }
  | { kind: 'looking-up'; barcode: string }
  | { kind: 'not-found'; barcode: string; productName: string | null; brand: string | null }
  | { kind: 'error'; message: string };

/** Local cache first (it may hold a label photo's ingredients), then Open Beauty Facts. */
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
  const [permission, requestPermission] = useCameraPermissions();
  const [status, setStatus] = useState<Status>({ kind: 'scanning' });
  const gate = useRef(createScanGate());

  useFocusEffect(
    useCallback(() => {
      gate.current.release();
      setStatus({ kind: 'scanning' });
    }, []),
  );

  const onScanned = async ({ data }: BarcodeScanningResult) => {
    if (!gate.current.tryAcquire(data)) return;
    setStatus({ kind: 'looking-up', barcode: data });
    try {
      const { product, note } = await findProduct(data);
      if (!product?.ingredientsText.trim()) {
        setStatus({ kind: 'not-found', barcode: product?.barcode ?? data, productName: product?.productName ?? null, brand: product?.brand ?? null });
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
      setStatus({ kind: 'error', message: "Couldn't reach Open Beauty Facts. Try again or photograph the label." });
    }
  };

  const rescan = () => {
    gate.current.release();
    setStatus({ kind: 'scanning' });
  };

  if (!permission) return <ActivityIndicator style={styles.loading} />;
  if (!permission.granted) {
    return (
      <View style={styles.panel}>
        <Text style={styles.message}>Allergen Check needs the camera to scan barcodes.</Text>
        <Button title="Allow camera" onPress={requestPermission} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={status.kind === 'scanning' ? onScanned : undefined}
      />
      <View style={styles.panel}>
        {status.kind === 'scanning' ? <Text style={styles.message}>Point the camera at the product's barcode.</Text> : null}
        {status.kind === 'looking-up' ? (
          <>
            <ActivityIndicator />
            <Text style={styles.message}>Looking up and checking {status.barcode}…</Text>
          </>
        ) : null}
        {status.kind === 'not-found' ? (
          <>
            <Text style={styles.message}>
              {status.productName ? `${status.productName} has no ingredient list in the database.` : 'Not in the database.'} Photograph
              the label?
            </Text>
            <Button
              title="Photograph label"
              onPress={() =>
                router.push({
                  pathname: '/photo',
                  params: { barcode: status.barcode, productName: status.productName ?? '', brand: status.brand ?? '' },
                })
              }
            />
            <Button title="Scan another" variant="secondary" onPress={rescan} />
          </>
        ) : null}
        {status.kind === 'error' ? (
          <>
            <Text style={styles.message}>{status.message}</Text>
            <Button title="Try again" onPress={rescan} />
            <Button title="Photograph label" variant="secondary" onPress={() => router.push('/photo')} />
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 40 },
  container: { flex: 1 },
  camera: { flex: 1 },
  panel: { padding: 16, gap: 10, backgroundColor: 'white' },
  message: { fontSize: 16, color: colors.text },
});
