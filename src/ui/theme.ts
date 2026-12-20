import type { Verdict } from '../core/types';

export const VERDICT_COLOR: Record<Verdict, string> = {
  contains: '#C62828',
  unknown: '#616161',
  check: '#EF8F00',
  clear: '#2E7D32',
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  contains: 'Contains your allergen',
  unknown: "Can't tell — ingredient list looks incomplete",
  check: 'Check these',
  clear: 'No matches found',
};

export const colors = {
  text: '#1B1B1F',
  muted: '#5F6368',
  border: '#DADCE0',
  surface: '#F5F5F7',
  primary: '#1A4D8F',
};

export const LABEL_REMINDER = 'Always read the physical label before use.';
