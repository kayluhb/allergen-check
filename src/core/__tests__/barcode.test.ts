import { barcodeCandidates, canonicalBarcode, expandUpcE } from '../barcode';

test('canonicalBarcode gives UPC-A and EAN-13 forms of one product the same key', () => {
  expect(canonicalBarcode('0123456789012')).toBe('123456789012');
  expect(canonicalBarcode('123456789012')).toBe('123456789012');
});

test('canonicalBarcode expands UPC-E to its UPC-A', () => {
  expect(canonicalBarcode('04252614')).toBe('042100005264');
});

test('canonicalBarcode leaves non-zero EAN-13 as-is', () => {
  expect(canonicalBarcode('8710522417379')).toBe('8710522417379');
});

test('d6 in 0-2', () => expect(expandUpcE('04252614')).toBe('042100005264'));
test('d6 in 5-9', () => expect(expandUpcE('01234565')).toBe('012345000065'));
test('d6 = 3', () => expect(expandUpcE('0123453' + checkOf('01230000045'))).toBe('01230000045' + checkOf('01230000045')));
test('d6 = 4', () => expect(expandUpcE('0123454' + checkOf('01234000005'))).toBe('01234000005' + checkOf('01234000005')));
test('6 digits assumes number system 0 and computes the check digit', () => expect(expandUpcE('425261')).toBe('042100005264'));
test('7 digits (number system + 6) computes the check digit', () => expect(expandUpcE('0425261')).toBe('042100005264'));
test('8 digits with a wrong check digit is not UPC-E (likely EAN-8)', () => expect(expandUpcE('04252619')).toBeNull());
test('number system other than 0/1 is not UPC-E', () => expect(expandUpcE('54252614')).toBeNull());
test('other lengths are not UPC-E', () => expect(expandUpcE('123456789012')).toBeNull());

test('barcodeCandidates expands UPC-E to UPC-A and EAN-13', () => {
  expect(barcodeCandidates('04252614')).toEqual(['04252614', '042100005264', '0042100005264']);
});

test('barcodeCandidates pads 12-digit UPC-A to EAN-13', () => {
  expect(barcodeCandidates('123456789012')).toEqual(['123456789012', '0123456789012']);
});

test('barcodeCandidates strips leading 0 from 13-digit EAN-13 to UPC-A', () => {
  expect(barcodeCandidates('0123456789012')).toEqual(['0123456789012', '123456789012']);
});

test('barcodeCandidates leaves non-zero EAN-13 as-is', () => {
  expect(barcodeCandidates('8710522417379')).toEqual(['8710522417379']);
});

function checkOf(eleven: string) {
  const d = eleven.split('').map(Number);
  const sum = d.reduce((acc, n, i) => acc + (i % 2 === 0 ? n * 3 : n), 0);
  return String((10 - (sum % 10)) % 10);
}
