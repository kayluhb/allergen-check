import type { AllergenTerm } from '../core/types';
import { getDb } from './db';

type TermRow = { id: number; allergen: string; term: string; level: AllergenTerm['level']; requires_fragrance_toggle: number };

const fromRow = (r: TermRow): AllergenTerm => ({
  id: r.id,
  allergen: r.allergen,
  term: r.term,
  level: r.level,
  requiresFragranceToggle: r.requires_fragrance_toggle === 1,
});

export async function listTerms(): Promise<AllergenTerm[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TermRow>('SELECT * FROM allergen_terms ORDER BY allergen, level, term');
  return rows.map(fromRow);
}

export async function addTerm(t: AllergenTerm): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT INTO allergen_terms (allergen, term, level, requires_fragrance_toggle) VALUES (?, ?, ?, ?)', [
    t.allergen,
    t.term,
    t.level,
    t.requiresFragranceToggle ? 1 : 0,
  ]);
}

export async function updateTerm(t: AllergenTerm & { id: number }): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE allergen_terms SET allergen = ?, term = ?, level = ?, requires_fragrance_toggle = ? WHERE id = ?', [
    t.allergen,
    t.term,
    t.level,
    t.requiresFragranceToggle ? 1 : 0,
    t.id,
  ]);
}

export async function deleteTerm(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM allergen_terms WHERE id = ?', [id]);
}

/** Adds the given terms in one transaction (used when picking a preset from the library). */
export async function addTerms(terms: AllergenTerm[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const t of terms) {
      await db.runAsync('INSERT INTO allergen_terms (allergen, term, level, requires_fragrance_toggle) VALUES (?, ?, ?, ?)', [
        t.allergen,
        t.term,
        t.level,
        t.requiresFragranceToggle ? 1 : 0,
      ]);
    }
  });
}
