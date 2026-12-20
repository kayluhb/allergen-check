import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

import type { Verdict } from '../core/types';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export const colors = {
  paper: '#F3F4F8',
  surface: '#FFFFFF',
  sunken: '#E9EBF2',
  text: '#161B2E',
  muted: '#5D6379',
  faint: '#8A8FA3',
  border: '#DFE2EB',
  primary: '#2E3A9E',
  primaryPressed: '#242E80',
  primaryTint: '#E6E8F7',
  danger: '#B3261E',
  dangerTint: '#FBE9E7',
  scrim: 'rgba(22, 27, 46, 0.45)',
};

export const radius = { sm: 8, md: 14, lg: 22, pill: 999 };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const type = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: '800' as const, color: colors.text, letterSpacing: -0.4 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const, color: colors.text },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 16, lineHeight: 23, color: colors.text },
  label: { fontSize: 14, lineHeight: 19, fontWeight: '600' as const, color: colors.text },
  small: { fontSize: 13, lineHeight: 18, color: colors.muted },
};

type VerdictStyle = { color: string; tint: string; icon: IconName; label: string; short: string; explain: string };

export const VERDICT: Record<Verdict, VerdictStyle> = {
  contains: {
    color: '#B3261E',
    tint: '#FBE9E7',
    icon: 'close-circle',
    label: 'Contains your allergen',
    short: 'Contains',
    explain: 'At least one of your allergens is in this ingredient list.',
  },
  check: {
    color: '#A65F00',
    tint: '#FFF1DB',
    icon: 'alert-circle',
    label: 'Check these',
    short: 'Check',
    explain: 'Some ingredients are related to your allergens. Look them over before using this.',
  },
  unknown: {
    color: '#50576B',
    tint: '#ECEEF3',
    icon: 'help-circle',
    label: "Can't tell",
    short: "Can't tell",
    explain: 'The ingredient list looks empty or cut off, so this result is incomplete. Photograph the label to check it properly.',
  },
  clear: {
    color: '#1D7044',
    tint: '#E2F3E8',
    icon: 'checkmark-circle',
    label: 'No matches found',
    short: 'No matches',
    explain: "None of your listed allergen names appear in this ingredient list. That doesn't guarantee it's safe.",
  },
};

export const LABEL_REMINDER = 'Always read the physical label before use.';
