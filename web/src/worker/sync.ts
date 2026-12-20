import type { Changes, CheckWire, SyncRequest, SyncResponse } from "../../../src/sync/protocol.ts";

const REV = "(SELECT value FROM meta WHERE key = 'rev')";

/**
 * One statement per table, reading the whole batch from a JSON parameter with json_each, so a push stays within
 * D1's per-request query limit however many rows it carries. A row only replaces a newer one's data if its
 * `updatedAt` is later, and a deleted row is never revived.
 */
const UPSERT = {
	checks: `
		INSERT INTO checks (uid, created_at, source, barcode, product_name, brand, ingredients_text, verdict, matches_json, gemini_json, updated_at, rev)
		SELECT value->>'uid', value->>'createdAt', value->>'source', value->>'barcode', value->>'productName', value->>'brand',
			value->>'ingredientsText', value->>'verdict', value->'matches', value->'gemini', value->>'updatedAt', ${REV}
		FROM json_each(?1) WHERE true
		ON CONFLICT (uid) DO UPDATE SET created_at = excluded.created_at, source = excluded.source, barcode = excluded.barcode,
			product_name = excluded.product_name, brand = excluded.brand, ingredients_text = excluded.ingredients_text,
			verdict = excluded.verdict, matches_json = excluded.matches_json, gemini_json = excluded.gemini_json,
			updated_at = excluded.updated_at, rev = excluded.rev
		WHERE checks.deleted = 0 AND excluded.updated_at > checks.updated_at`,
	terms: `
		INSERT INTO allergen_terms (uid, allergen, term, level, requires_fragrance_toggle, updated_at, rev)
		SELECT value->>'uid', value->>'allergen', value->>'term', value->>'level', iif(value->>'requiresFragranceToggle', 1, 0),
			value->>'updatedAt', ${REV}
		FROM json_each(?1) WHERE true
		ON CONFLICT (uid) DO UPDATE SET allergen = excluded.allergen, term = excluded.term, level = excluded.level,
			requires_fragrance_toggle = excluded.requires_fragrance_toggle, updated_at = excluded.updated_at, rev = excluded.rev
		WHERE allergen_terms.deleted = 0 AND excluded.updated_at > allergen_terms.updated_at`,
	products: `
		INSERT INTO products_cache (barcode, product_name, brand, ingredients_text, source, updated_at, rev)
		SELECT value->>'barcode', value->>'productName', value->>'brand', value->>'ingredientsText', value->>'source',
			value->>'updatedAt', ${REV}
		FROM json_each(?1) WHERE true
		ON CONFLICT (barcode) DO UPDATE SET product_name = excluded.product_name, brand = excluded.brand,
			ingredients_text = excluded.ingredients_text, source = excluded.source, updated_at = excluded.updated_at, rev = excluded.rev
		WHERE excluded.updated_at > products_cache.updated_at`,
	settings: `
		INSERT INTO settings (key, value, updated_at, rev)
		SELECT value->>'key', value->>'value', value->>'updatedAt', ${REV}
		FROM json_each(?1) WHERE true
		ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, rev = excluded.rev
		WHERE excluded.updated_at > settings.updated_at`,
	deletedChecks: `
		UPDATE checks SET deleted = 1, rev = ${REV}, updated_at = ?2, barcode = NULL, product_name = NULL, brand = NULL,
			ingredients_text = '', matches_json = '[]', gemini_json = '{}'
		WHERE deleted = 0 AND uid IN (SELECT value FROM json_each(?1))`,
	deletedTerms: `
		UPDATE allergen_terms SET deleted = 1, rev = ${REV}, updated_at = ?2
		WHERE deleted = 0 AND uid IN (SELECT value FROM json_each(?1))`,
} satisfies Record<keyof Changes, string>;

const DEDUPE_TERMS = `
	UPDATE allergen_terms SET deleted = 1, rev = ${REV}, updated_at = ?1
	WHERE deleted = 0 AND EXISTS (
		SELECT 1 FROM allergen_terms other
		WHERE other.deleted = 0
			AND lower(other.allergen) = lower(allergen_terms.allergen)
			AND lower(other.term) = lower(allergen_terms.term)
			AND (other.updated_at > allergen_terms.updated_at
				OR (other.updated_at = allergen_terms.updated_at AND other.uid > allergen_terms.uid))
	)`;

type CheckRow = {
	uid: string;
	created_at: string;
	source: CheckWire["source"];
	barcode: string | null;
	product_name: string | null;
	brand: string | null;
	ingredients_text: string;
	verdict: CheckWire["verdict"];
	matches_json: string;
	gemini_json: string;
	updated_at: string;
	deleted: number;
};
type TermRow = {
	uid: string;
	allergen: string;
	term: string;
	level: "definite" | "check";
	requires_fragrance_toggle: number;
	updated_at: string;
	deleted: number;
};
type ProductRow = {
	barcode: string;
	product_name: string | null;
	brand: string | null;
	ingredients_text: string;
	source: "obf" | "photo";
	updated_at: string;
};
type SettingRow = { key: string; value: string; updated_at: string };

const CHANGE_KEYS = Object.keys(UPSERT) as (keyof Changes)[];

export class BadRequest extends Error {}

export function parseSyncRequest(body: unknown): SyncRequest {
	const req = body as Partial<SyncRequest> | null;
	const since = req?.since;
	const changes = req?.changes;
	if (
		typeof since !== "number" ||
		!Number.isInteger(since) ||
		since < 0 ||
		typeof changes !== "object" ||
		changes === null
	) {
		throw new BadRequest("expected { since, changes }");
	}
	for (const key of CHANGE_KEYS) {
		if (!Array.isArray(changes[key])) throw new BadRequest(`changes.${key} must be an array`);
	}
	return { since, changes };
}

/** Applies the client's changes, then returns every row changed after `since`, in one transaction. */
export async function sync(db: D1Database, { since, changes }: SyncRequest): Promise<SyncResponse> {
	const deletedAt = new Date().toISOString();
	const writes = CHANGE_KEYS.filter((key) => changes[key].length > 0).map((key) => {
		const rows = JSON.stringify(changes[key]);
		const isDelete = key === "deletedChecks" || key === "deletedTerms";
		return isDelete
			? db.prepare(UPSERT[key]).bind(rows, deletedAt)
			: db.prepare(UPSERT[key]).bind(rows);
	});
	const dedupe = changes.terms.length > 0 ? [db.prepare(DEDUPE_TERMS).bind(deletedAt)] : [];
	const reads = [
		db.prepare("SELECT value FROM meta WHERE key = 'rev'"),
		db.prepare("SELECT * FROM checks WHERE rev > ?").bind(since),
		db.prepare("SELECT * FROM allergen_terms WHERE rev > ?").bind(since),
		db.prepare("SELECT * FROM products_cache WHERE rev > ?").bind(since),
		db.prepare("SELECT * FROM settings WHERE rev > ?").bind(since),
	];
	const bump = writes.length
		? [db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'rev'")]
		: [];
	const results = await db.batch([...bump, ...writes, ...dedupe, ...reads]);
	const [revRows, checks, terms, products, settings] = results.slice(-reads.length) as [
		D1Result<{ value: number }>,
		D1Result<CheckRow>,
		D1Result<TermRow>,
		D1Result<ProductRow>,
		D1Result<SettingRow>,
	];

	return {
		rev: revRows.results[0]?.value ?? 0,
		changes: {
			checks: checks.results
				.filter((r) => !r.deleted)
				.map((r) => ({
					uid: r.uid,
					createdAt: r.created_at,
					source: r.source,
					barcode: r.barcode,
					productName: r.product_name,
					brand: r.brand,
					ingredientsText: r.ingredients_text,
					verdict: r.verdict,
					matches: JSON.parse(r.matches_json),
					gemini: JSON.parse(r.gemini_json),
					updatedAt: r.updated_at,
				})),
			terms: terms.results
				.filter((r) => !r.deleted)
				.map((r) => ({
					uid: r.uid,
					allergen: r.allergen,
					term: r.term,
					level: r.level,
					requiresFragranceToggle: r.requires_fragrance_toggle === 1,
					updatedAt: r.updated_at,
				})),
			products: products.results.map((r) => ({
				barcode: r.barcode,
				productName: r.product_name,
				brand: r.brand,
				ingredientsText: r.ingredients_text,
				source: r.source,
				updatedAt: r.updated_at,
			})),
			settings: settings.results.map((r) => ({
				key: r.key,
				value: r.value,
				updatedAt: r.updated_at,
			})),
			deletedChecks: checks.results.filter((r) => r.deleted).map((r) => r.uid),
			deletedTerms: terms.results.filter((r) => r.deleted).map((r) => r.uid),
		},
	};
}
