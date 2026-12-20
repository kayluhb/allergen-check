import type { Match, Suggestion } from '../types';
import { computeVerdict, looksIncomplete } from '../verdict';

const definite: Match = { allergen: 'benzalkonium', term: 'benzalkonium chloride', level: 'definite', ingredient: 'Benzalkonium Chloride' };
const check: Match = { allergen: 'benzalkonium', term: 'cetrimonium chloride', level: 'check', ingredient: 'Cetrimonium Chloride' };
const suggestion: Suggestion = { ingredient: 'Mel', allergen: 'propolis', reason: 'Honey can contain propolis.' };
const full = 'Aqua, Glycerin, Cetyl Alcohol';

test('empty text is unknown', () => {
  expect(computeVerdict('', [], [])).toBe('unknown');
});

test('fewer than 3 ingredients is unknown', () => {
  expect(computeVerdict('Aqua, Glycerin', [], [])).toBe('unknown');
});

test('trailing ellipsis is unknown', () => {
  expect(computeVerdict('Aqua, Glycerin, Cetyl Alcohol, Parfum...', [], [])).toBe('unknown');
  expect(looksIncomplete('Aqua, Glycerin, Cetyl Alcohol…')).toBe(true);
  expect(looksIncomplete('Aqua, Glycerin, Cetyl Alcohol, etc.')).toBe(true);
});

test('a definite match wins over incomplete text', () => {
  expect(computeVerdict('Benzalkonium Chloride', [definite], [])).toBe('contains');
});

test('a check match on complete text is check', () => {
  expect(computeVerdict(full, [check], [])).toBe('check');
});

test('a suggestion alone is check', () => {
  expect(computeVerdict(full, [], [suggestion])).toBe('check');
});

test('nothing found on complete text is clear', () => {
  expect(computeVerdict(full, [], [])).toBe('clear');
  expect(looksIncomplete(full)).toBe(false);
});
