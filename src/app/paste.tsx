import { router } from 'expo-router';
import { useState } from 'react';

import { checkAndSave } from '../checkAndSave';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { TextField } from '../ui/TextField';

export default function Paste() {
  const [ingredients, setIngredients] = useState('');
  const [productName, setProductName] = useState('');
  const [brand, setBrand] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      const id = await checkAndSave({
        source: 'text',
        ingredientsText: ingredients,
        productName: productName.trim() || null,
        brand: brand.trim() || null,
      });
      router.replace(`/result/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Screen footer={<Button title="Check ingredients" icon="shield-checkmark-outline" onPress={check} busy={busy} disabled={!ingredients.trim()} />}>
      {error ? (
        <Notice tone="error" title="Couldn't run the check">
          {error}
        </Notice>
      ) : null}
      <TextField
        label="Ingredients"
        hint="Paste the full list. Commas, semicolons, or line breaks between ingredients all work."
        multiline
        minHeight={200}
        value={ingredients}
        onChangeText={setIngredients}
        placeholder="Aqua, Glycerin, Cetearyl Alcohol…"
        autoFocus
      />
      <TextField
        label="Product name (optional)"
        value={productName}
        onChangeText={setProductName}
        placeholder="So you can find it in Products"
        autoCapitalize="words"
        returnKeyType="next"
      />
      <TextField
        label="Brand (optional)"
        value={brand}
        onChangeText={setBrand}
        placeholder="Manufacturer or brand"
        autoCapitalize="words"
        returnKeyType="done"
      />
    </Screen>
  );
}
