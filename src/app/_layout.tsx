import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { startAutoSync } from '../sync/sync';
import { FeedbackProvider } from '../ui/Feedback';
import { colors } from '../ui/theme';

export default function RootLayout() {
  useEffect(() => startAutoSync(), []);

  return (
    <FeedbackProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.paper },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.paper },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false, title: 'Allergen Check' }} />
        <Stack.Screen
          name="scan"
          options={{ title: 'Scan barcode', headerStyle: { backgroundColor: 'black' }, headerTintColor: 'white', contentStyle: { backgroundColor: 'black' } }}
        />
        <Stack.Screen name="photo" options={{ title: 'Photograph label' }} />
        <Stack.Screen name="paste" options={{ title: 'Paste ingredients' }} />
        <Stack.Screen name="result/[id]" options={{ title: '' }} />
        <Stack.Screen name="history" options={{ title: 'Products' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="allergens" options={{ title: 'Allergen list' }} />
      </Stack>
    </FeedbackProvider>
  );
}
