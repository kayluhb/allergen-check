import { fetchWithTimeout } from '../http';

test('aborts a request that never answers', async () => {
  const hang = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
    })) as unknown as typeof fetch;
  await expect(fetchWithTimeout(hang, 'https://example.test', {}, 20)).rejects.toThrow(/timed out/);
});

test('passes a fast response through', async () => {
  const ok = (async () => ({ ok: true, status: 200 }) as Response) as unknown as typeof fetch;
  await expect(fetchWithTimeout(ok, 'https://example.test', {}, 1000)).resolves.toMatchObject({ status: 200 });
});
