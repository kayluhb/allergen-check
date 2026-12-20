/** The camera reports the same barcode many times a second; let one scan through until released. */
export function createScanGate() {
  let busy = false;
  return {
    tryAcquire(_code: string): boolean {
      if (busy) return false;
      busy = true;
      return true;
    },
    release() {
      busy = false;
    },
  };
}
