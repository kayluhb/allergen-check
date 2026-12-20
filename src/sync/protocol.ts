import type { CheckRecord, Level } from '../core/types';

/**
 * The wire format shared by the phone and the website's Worker (web/src/worker).
 * Rows are matched by `uid` (or `barcode`/`key`); the newer `updatedAt` wins, and deletes always win.
 * Timestamps are ISO strings from `Date.toISOString()`, so they compare correctly as strings.
 */
export type CheckWire = Omit<CheckRecord, 'id' | 'photoPath'> & { uid: string; updatedAt: string };

export type TermWire = { uid: string; allergen: string; term: string; level: Level; requiresFragranceToggle: boolean; updatedAt: string };

export type ProductWire = {
  barcode: string;
  productName: string | null;
  brand: string | null;
  ingredientsText: string;
  source: 'obf' | 'photo';
  updatedAt: string;
};

export type SettingWire = { key: string; value: string; updatedAt: string };

export type Changes = {
  checks: CheckWire[];
  terms: TermWire[];
  products: ProductWire[];
  settings: SettingWire[];
  deletedChecks: string[];
  deletedTerms: string[];
};

/** `since` is the last `rev` the client applied; 0 pulls everything. */
export type SyncRequest = { since: number; changes: Changes };

export type SyncResponse = { rev: number; changes: Changes };

export const emptyChanges = (): Changes => ({ checks: [], terms: [], products: [], settings: [], deletedChecks: [], deletedTerms: [] });
