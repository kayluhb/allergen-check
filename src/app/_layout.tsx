import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack>
        <Stack.Screen name="index" options={{ title: 'Allergen Check' }} />
        <Stack.Screen name="scan" options={{ title: 'Scan barcode' }} />
        <Stack.Screen name="photo" options={{ title: 'Photograph label' }} />
        <Stack.Screen name="paste" options={{ title: 'Paste ingredients' }} />
        <Stack.Screen name="result/[id]" options={{ title: 'Result' }} />
        <Stack.Screen name="history" options={{ title: 'History' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="allergens" options={{ title: 'Allergen list' }} />
      </Stack>
    </>
  );
}
