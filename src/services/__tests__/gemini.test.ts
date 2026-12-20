import { DEFAULT_MODEL, extractLabel, FALLBACK_MODEL, MODEL_OPTIONS, reviewIngredients } from '../gemini';

const cfg = { apiKey: 'test-key', model: DEFAULT_MODEL };

/** Fake fetch returning a Gemini generateContent response whose text part is `text`. */
function geminiReturning(text: string, status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
      text: async () => 'quota exceeded',
    } as unknown as Response;
  }) as unknown as typeof fetch;
  return { fn, calls };
}

test('extractLabel posts the image to the configured model and parses JSON', async () => {
  const payload = { productName: 'Lip Balm', brand: 'Acme', ingredientsText: 'Cera Alba, Propolis Extract, Mel', legible: true };
  const { fn, calls } = geminiReturning(JSON.stringify(payload));
  expect(await extractLabel('BASE64DATA', cfg, fn)).toEqual(payload);
  expect(calls[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
  expect(calls[0].init.method).toBe('POST');
  expect((calls[0].init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
  const body = JSON.parse(calls[0].init.body as string);
  expect(body.contents[0].parts).toContainEqual({ inline_data: { mime_type: 'image/jpeg', data: 'BASE64DATA' } });
  expect(body.generationConfig.responseMimeType).toBe('application/json');
});

test('reviewIngredients returns parsed suggestions', async () => {
  const suggestions = [{ ingredient: 'Mel', allergen: 'propolis', reason: 'Honey can carry propolis.' }];
  const { fn } = geminiReturning(JSON.stringify({ suggestions }));
  expect(await reviewIngredients('Aqua, Mel, Glycerin', ['benzalkonium', 'propolis'], cfg, fn)).toEqual(suggestions);
});

test('HTTP 429 rejects with Gemini prefix', async () => {
  const { fn } = geminiReturning('{}', 429);
  await expect(reviewIngredients('Aqua', ['propolis'], cfg, fn)).rejects.toThrow(/^Gemini:/);
});

test('non-JSON text part rejects with Gemini prefix', async () => {
  const { fn } = geminiReturning('Sorry, I cannot help with that.');
  await expect(extractLabel('X', cfg, fn)).rejects.toThrow(/^Gemini:/);
});

test('network failure rejects with Gemini prefix', async () => {
  const fn = (async () => {
    throw new TypeError('Network request failed');
  }) as unknown as typeof fetch;
  await expect(reviewIngredients('Aqua', ['propolis'], cfg, fn)).rejects.toThrow(/^Gemini:/);
});

test('label prompt asks for every ingredient section, including Drug Facts actives', async () => {
  const { fn, calls } = geminiReturning(JSON.stringify({ ingredientsText: 'x', legible: true }));
  await extractLabel('X', cfg, fn);
  const prompt = JSON.parse(calls[0].init.body as string).contents[0].parts[1].text as string;
  expect(prompt).toMatch(/Active ingredient/);
  expect(prompt).toMatch(/Inactive ingredients/);
  expect(prompt).toMatch(/May contain/);
});

test('label reading allows 20s per attempt, then one fallback attempt (40s worst case)', async () => {
  jest.useFakeTimers();
  try {
    const hang = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('Aborted'))))) as unknown as typeof fetch;
    let settled = false;
    const p = extractLabel('X', cfg, hang).catch((e: Error) => {
      settled = true;
      return e;
    });
    await jest.advanceTimersByTimeAsync(21_000);
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(20_000);
    expect(((await p) as Error).message).toMatch(/^Gemini: request timed out after 20s/);
  } finally {
    jest.useRealTimers();
  }
});

describe('fallback model', () => {
  /** Fake fetch answering per model: a number is an HTTP error status, a string is the JSON text part. */
  function byModel(answers: Record<string, number | string>) {
    const models: string[] = [];
    const fn = (async (url: string) => {
      const model = /models\/([^:]+):/.exec(url)![1];
      models.push(model);
      const a = answers[model];
      const ok = typeof a === 'string';
      return {
        ok,
        status: ok ? 200 : a,
        json: async () => ({ candidates: [{ content: { parts: [{ text: ok ? a : '{}' }] } }] }),
      } as unknown as Response;
    }) as unknown as typeof fetch;
    return { fn, models };
  }
  const label = JSON.stringify({ ingredientsText: 'Aqua, Glycerin, Mel', legible: true });

  test('an overloaded model (503) falls back to the fallback model', async () => {
    const { fn, models } = byModel({ 'gemini-3.5-flash-lite': 503, [FALLBACK_MODEL]: label });
    await expect(extractLabel('X', { apiKey: 'k', model: 'gemini-3.5-flash-lite' }, fn)).resolves.toMatchObject({ legible: true });
    expect(models).toEqual(['gemini-3.5-flash-lite', FALLBACK_MODEL]);
  });

  test('rate limiting (429) also falls back', async () => {
    const { fn, models } = byModel({ 'gemini-3.5-flash-lite': 429, [FALLBACK_MODEL]: label });
    await extractLabel('X', { apiKey: 'k', model: 'gemini-3.5-flash-lite' }, fn);
    expect(models).toHaveLength(2);
  });

  test('a request error (400) does not fall back', async () => {
    const { fn, models } = byModel({ 'gemini-3.5-flash-lite': 400, [FALLBACK_MODEL]: label });
    await expect(extractLabel('X', { apiKey: 'k', model: 'gemini-3.5-flash-lite' }, fn)).rejects.toThrow(/^Gemini: HTTP 400/);
    expect(models).toEqual(['gemini-3.5-flash-lite']);
  });

  test('no second attempt when the chosen model is already the fallback', async () => {
    const { fn, models } = byModel({ [FALLBACK_MODEL]: 503 });
    await expect(reviewIngredients('Aqua', ['propolis'], { apiKey: 'k', model: FALLBACK_MODEL }, fn)).rejects.toThrow(/^Gemini: HTTP 503/);
    expect(models).toEqual([FALLBACK_MODEL]);
  });

  test('both failing reports the fallback error', async () => {
    const { fn } = byModel({ 'gemini-3.5-flash-lite': 503, [FALLBACK_MODEL]: 500 });
    await expect(extractLabel('X', { apiKey: 'k', model: 'gemini-3.5-flash-lite' }, fn)).rejects.toThrow(/^Gemini: HTTP 500/);
  });

  test('model options lead with the recommended default and include the fallback', () => {
    expect(MODEL_OPTIONS[0]).toEqual({ id: DEFAULT_MODEL, label: expect.stringMatching(/recommended/i) });
    expect(MODEL_OPTIONS.map((o) => o.id)).toContain(FALLBACK_MODEL);
  });
});
