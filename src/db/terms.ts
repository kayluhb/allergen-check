import type { AllergenTerm } from '../core/types';
import { getDb, NEW_UID, notifyLocalChange, now } from './db';

type TermRow = { id: number; allergen: string; term: string; level: AllergenTerm['level']; requires_fragrance_toggle: number };

const fromRow = (r: TermRow): AllergenTerm => ({
  id: r.id,
  allergen: r.allergen,
  term: r.term,
  level: r.level,
  requiresFragranceToggle: r.requires_fragrance_toggle === 1,
});

const INSERT_TERM = `INSERT INTO allergen_terms (allergen, term, level, requires_fragrance_toggle, uid, updated_at) VALUES (?, ?, ?, ?, ${NEW_UID}, ?)`;

const insertParams = (t: AllergenTerm) => [t.allergen, t.term, t.level, t.requiresFragranceToggle ? 1 : 0, now()];

export async function listTerms(): Promise<AllergenTerm[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TermRow>('SELECT * FROM allergen_terms ORDER BY allergen, level, term');
  return rows.map(fromRow);
}

export async function addTerm(t: AllergenTerm): Promise<void> {
  const db = await getDb();
  await db.runAsync(INSERT_TERM, insertParams(t));
  notifyLocalChange();
}

export async function updateTerm(t: AllergenTerm & { id: number }): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE allergen_terms SET allergen = ?, term = ?, level = ?, requires_fragrance_toggle = ?, updated_at = ?, dirty = 1 WHERE id = ?',
    [t.allergen, t.term, t.level, t.requiresFragranceToggle ? 1 : 0, now(), t.id],
  );
  notifyLocalChange();
}

export async function deleteTerm(id: number): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync("INSERT OR IGNORE INTO sync_deletes (tbl, uid) SELECT 'allergen_terms', uid FROM allergen_terms WHERE id = ?", [id]);
    await db.runAsync('DELETE FROM allergen_terms WHERE id = ?', [id]);
  });
  notifyLocalChange();
}

export async function deleteAllergen(allergen: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync("INSERT OR IGNORE INTO sync_deletes (tbl, uid) SELECT 'allergen_terms', uid FROM allergen_terms WHERE allergen = ?", [allergen]);
    await db.runAsync('DELETE FROM allergen_terms WHERE allergen = ?', [allergen]);
  });
  notifyLocalChange();
}

/** Adds the given terms in one transaction (used when picking a preset from the library). */
export async function addTerms(terms: AllergenTerm[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const t of terms) await db.runAsync(INSERT_TERM, insertParams(t));
  });
  notifyLocalChange();
}
