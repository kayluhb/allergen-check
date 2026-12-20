import { createScanGate } from '../scanGate';

test('only the first scan gets through until released', () => {
  const gate = createScanGate();
  expect(gate.tryAcquire('123')).toBe(true);
  expect(gate.tryAcquire('123')).toBe(false);
  expect(gate.tryAcquire('456')).toBe(false);
  gate.release();
  expect(gate.tryAcquire('456')).toBe(true);
});
