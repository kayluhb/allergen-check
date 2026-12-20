import { applyD1Migrations } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { beforeAll, expect, it } from "vite-plus/test";

import {
	emptyChanges,
	type Changes,
	type CheckWire,
	type SyncResponse,
} from "../../src/sync/protocol.ts";

beforeAll(async () => {
	await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

const post = (body: unknown, token = "test-token") =>
	exports.default.fetch("https://example.com/api/sync", {
		method: "POST",
		headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
		body: JSON.stringify(body),
	});

async function sync(since: number, changes: Partial<Changes> = {}): Promise<SyncResponse> {
	const res = await post({ since, changes: { ...emptyChanges(), ...changes } });
	expect(res.status).toBe(200);
	return res.json();
}

const check = (uid: string, updatedAt: string, productName = "Lotion"): CheckWire => ({
	uid,
	createdAt: "2026-12-01T00:00:00.000Z",
	source: "barcode",
	barcode: "123",
	productName,
	brand: "Acme",
	ingredientsText: "water, benzalkonium chloride",
	verdict: "contains",
	matches: [
		{
			allergen: "benzalkonium",
			term: "benzalkonium chloride",
			level: "definite",
			ingredient: "benzalkonium chloride",
		},
	],
	gemini: { ran: false, suggestions: [] },
	updatedAt,
});

it("rejects a missing or wrong token", async () => {
	expect((await post({ since: 0, changes: emptyChanges() }, "nope")).status).toBe(401);
	expect((await post({ since: 0, changes: emptyChanges() }, "")).status).toBe(401);
});

it("rejects a malformed body", async () => {
	expect((await post({ since: "x" })).status).toBe(400);
});

it("stores pushed rows and returns only rows changed after `since`", async () => {
	const first = await sync(0, {
		checks: [check("c1", "2026-12-01T00:00:00.000Z")],
		terms: [
			{
				uid: "t1",
				allergen: "benzalkonium",
				term: "BAK",
				level: "definite",
				requiresFragranceToggle: true,
				updatedAt: "2026-12-01T00:00:00.000Z",
			},
		],
		settings: [{ key: "fragrance_on", value: "false", updatedAt: "2026-12-01T00:00:00.000Z" }],
	});
	expect(first.changes.checks).toEqual([check("c1", "2026-12-01T00:00:00.000Z")]);
	expect(first.changes.terms[0]).toMatchObject({ uid: "t1", requiresFragranceToggle: true });
	expect(first.changes.settings).toEqual([
		{ key: "fragrance_on", value: "false", updatedAt: "2026-12-01T00:00:00.000Z" },
	]);

	const idle = await sync(first.rev);
	expect(idle.rev).toBe(first.rev);
	expect(idle.changes.checks).toEqual([]);
});

it("keeps the newer edit when two clients edit the same row", async () => {
	const base = await sync(0, { checks: [check("c2", "2026-12-02T00:00:00.000Z", "Original")] });
	await sync(base.rev, { checks: [check("c2", "2026-12-04T00:00:00.000Z", "Newer")] });
	const stale = await sync(base.rev, {
		checks: [check("c2", "2026-12-03T00:00:00.000Z", "Older")],
	});
	expect(stale.changes.checks.find((c) => c.uid === "c2")?.productName).toBe("Newer");
});

it("propagates deletes and never revives a deleted row", async () => {
	const base = await sync(0, { checks: [check("c3", "2026-12-02T00:00:00.000Z")] });
	const deleted = await sync(base.rev, { deletedChecks: ["c3"] });
	expect(deleted.changes.deletedChecks).toContain("c3");

	const revived = await sync(deleted.rev, { checks: [check("c3", "2099-01-01T00:00:00.000Z")] });
	expect(revived.changes.checks.map((c) => c.uid)).not.toContain("c3");
	const all = await sync(0);
	expect(all.changes.checks.map((c) => c.uid)).not.toContain("c3");
	expect(all.changes.deletedChecks).toContain("c3");
});

it("collapses duplicate allergen terms pushed with different uids", async () => {
	const first = await sync(0, {
		terms: [
			{
				uid: "dup-1",
				allergen: "propolis",
				term: "Beeswax",
				level: "definite",
				requiresFragranceToggle: false,
				updatedAt: "2026-12-01T00:00:00.000Z",
			},
		],
	});
	const second = await sync(first.rev, {
		terms: [
			{
				uid: "dup-2",
				allergen: "propolis",
				term: "beeswax",
				level: "check",
				requiresFragranceToggle: false,
				updatedAt: "2026-12-02T00:00:00.000Z",
			},
		],
	});
	expect(second.changes.deletedTerms).toContain("dup-1");
	const all = await sync(0);
	const beeswax = all.changes.terms.filter(
		(t) => t.allergen === "propolis" && t.term.toLowerCase() === "beeswax",
	);
	expect(beeswax).toHaveLength(1);
	expect(beeswax[0].uid).toBe("dup-2");
});

it("only runs the Worker for /api/sync", async () => {
	expect((await exports.default.fetch("https://example.com/api/other")).status).toBe(404);
	expect((await exports.default.fetch("https://example.com/api/sync")).status).toBe(405);
});
