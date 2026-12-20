const digits = (s: string) => s.split('').map(Number);

/** UPC-A / EAN check digit for the first 11 digits of a UPC-A. */
function upcACheckDigit(first11: string): string {
  const sum = digits(first11).reduce((acc, n, i) => acc + (i % 2 === 0 ? n * 3 : n), 0);
  return String((10 - (sum % 10)) % 10);
}

function expandBody(numberSystem: string, d: string): string {
  const [d1, d2, d3, d4, d5, d6] = d.split('');
  if (d6 <= '2') return `${numberSystem}${d1}${d2}${d6}0000${d3}${d4}${d5}`;
  if (d6 === '3') return `${numberSystem}${d1}${d2}${d3}00000${d4}${d5}`;
  if (d6 === '4') return `${numberSystem}${d1}${d2}${d3}${d4}00000${d5}`;
  return `${numberSystem}${d1}${d2}${d3}${d4}${d5}0000${d6}`;
}

/**
 * Expands a UPC-E barcode (6, 7 or 8 digits, as scanners report it) to its 12-digit UPC-A.
 * Returns null when the code isn't plausibly UPC-E (e.g. an EAN-8 whose check digit doesn't fit).
 */
export function expandUpcE(code: string): string | null {
  if (!/^\d+$/.test(code)) return null;
  const parts =
    code.length === 6
      ? { ns: '0', body: code, check: null }
      : code.length === 7
        ? { ns: code[0], body: code.slice(1), check: null }
        : code.length === 8
          ? { ns: code[0], body: code.slice(1, 7), check: code[7] }
          : null;
  if (!parts || (parts.ns !== '0' && parts.ns !== '1')) return null;

  const first11 = expandBody(parts.ns, parts.body);
  const check = upcACheckDigit(first11);
  if (parts.check !== null && parts.check !== check) return null;
  return first11 + check;
}

const UPC_A_LENGTH = 12;
const EAN_13_LENGTH = 13;

/** One stable form per product (UPC-A when the code converts to one), so the same product never keys twice. */
export function canonicalBarcode(code: string): string {
  return expandUpcE(code) ?? (code.length === EAN_13_LENGTH && code.startsWith('0') ? code.slice(1) : code);
}

/**
 * All plausible barcode representations to try against caches and product databases:
 * raw code, UPC-E expanded to UPC-A, UPC-A zero-padded to EAN-13, and zero-prefixed EAN-13 stripped to UPC-A.
 */
export function barcodeCandidates(code: string): string[] {
  const upcA =
    expandUpcE(code) ??
    (code.length === UPC_A_LENGTH ? code : null) ??
    (code.length === EAN_13_LENGTH && code.startsWith('0') ? code.slice(1) : null);
  const candidates = [code, upcA, upcA && `0${upcA}`].filter((c): c is string => Boolean(c));
  return [...new Set(candidates)];
}
