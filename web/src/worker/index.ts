import { env } from "cloudflare:workers";

import { BadRequest, parseSyncRequest, sync } from "./sync.ts";

/** Hashes both sides first so the comparison takes the same time whatever the token's length. */
async function tokenMatches(provided: string, expected: string): Promise<boolean> {
	const encoder = new TextEncoder();
	const [a, b] = await Promise.all([
		crypto.subtle.digest("SHA-256", encoder.encode(provided)),
		crypto.subtle.digest("SHA-256", encoder.encode(expected)),
	]);
	return crypto.subtle.timingSafeEqual(a, b);
}

const json = (body: unknown, status = 200) =>
	Response.json(body, { status, headers: { "cache-control": "no-store" } });

export default {
	async fetch(request): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname !== "/api/sync") return json({ error: "not found" }, 404);
		if (request.method !== "POST") return json({ error: "method not allowed" }, 405);

		const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
		if (!env.SYNC_TOKEN || !(await tokenMatches(token, env.SYNC_TOKEN))) {
			return json({ error: "unauthorized" }, 401);
		}

		try {
			const req = parseSyncRequest(await request.json());
			const res = await sync(env.DB, req);
			console.log(
				JSON.stringify({
					event: "sync",
					since: req.since,
					rev: res.rev,
					pushed: Object.values(req.changes).reduce((n, rows) => n + rows.length, 0),
					pulled: Object.values(res.changes).reduce((n, rows) => n + rows.length, 0),
				}),
			);
			return json(res);
		} catch (e) {
			if (e instanceof BadRequest || e instanceof SyntaxError)
				return json({ error: e.message }, 400);
			console.error(JSON.stringify({ event: "sync_failed", error: String(e) }));
			return json({ error: "sync failed" }, 500);
		}
	},
} satisfies ExportedHandler;
