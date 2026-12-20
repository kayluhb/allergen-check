import { useCallback, useEffect, useRef, useState } from "react";

import {
	emptyChanges,
	type Changes,
	type CheckWire,
	type ProductWire,
	type SettingWire,
	type SyncResponse,
	type TermWire,
} from "../../../src/sync/protocol.ts";

const TOKEN_KEY = "allergen-check-token";
const POLL_MS = 30_000;

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) =>
	t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

export class Unauthorized extends Error {}

export async function postSync(
	token: string,
	since: number,
	changes: Changes,
): Promise<SyncResponse> {
	const res = await fetch("/api/sync", {
		method: "POST",
		headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
		body: JSON.stringify({ since, changes }),
	});
	if (res.status === 401) throw new Unauthorized("That access token isn't right.");
	if (!res.ok) throw new Error(`The server returned an error (${res.status}).`);
	return res.json();
}

export type Data = {
	checks: Map<string, CheckWire>;
	terms: Map<string, TermWire>;
	products: Map<string, ProductWire>;
	settings: Map<string, SettingWire>;
};

const emptyData = (): Data => ({
	checks: new Map(),
	terms: new Map(),
	products: new Map(),
	settings: new Map(),
});

/** Newer `updatedAt` wins, matching the server, so an echo of an older write never overwrites a newer local edit. */
function upsert<T extends { updatedAt: string }>(
	map: Map<string, T>,
	rows: T[],
	key: (r: T) => string,
) {
	for (const r of rows) {
		const current = map.get(key(r));
		if (!current || r.updatedAt >= current.updatedAt) map.set(key(r), r);
	}
}

function merge(data: Data, c: Changes): Data {
	const next: Data = {
		checks: new Map(data.checks),
		terms: new Map(data.terms),
		products: new Map(data.products),
		settings: new Map(data.settings),
	};
	upsert(next.checks, c.checks, (r) => r.uid);
	upsert(next.terms, c.terms, (r) => r.uid);
	upsert(next.products, c.products, (r) => r.barcode);
	upsert(next.settings, c.settings, (r) => r.key);
	for (const uid of c.deletedChecks) next.checks.delete(uid);
	for (const uid of c.deletedTerms) next.terms.delete(uid);
	return next;
}

export const now = () => new Date().toISOString();

export type Store = {
	data: Data | null;
	error: string | null;
	syncing: boolean;
	lastSyncedAt: Date | null;
	refresh: () => void;
	/** Applies the change on screen right away, then sends it. */
	save: (changes: Partial<Changes>) => Promise<void>;
};

export function useStore(token: string, onUnauthorized: () => void): Store {
	const [data, setData] = useState<Data | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [syncing, setSyncing] = useState(false);
	const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
	const rev = useRef(0);

	const run = useCallback(
		async (changes: Changes) => {
			setSyncing(true);
			try {
				const res = await postSync(token, rev.current, changes);
				rev.current = res.rev;
				setData((d) => merge(d ?? emptyData(), res.changes));
				setError(null);
				setLastSyncedAt(new Date());
			} catch (e) {
				if (e instanceof Unauthorized) return onUnauthorized();
				setError(e instanceof Error ? e.message : String(e));
				throw e;
			} finally {
				setSyncing(false);
			}
		},
		[token, onUnauthorized],
	);

	const refresh = useCallback(() => {
		run(emptyChanges()).catch(() => {});
	}, [run]);

	const save = useCallback(
		async (partial: Partial<Changes>) => {
			const changes = { ...emptyChanges(), ...partial };
			setData((d) => merge(d ?? emptyData(), changes));
			await run(changes);
		},
		[run],
	);

	useEffect(() => {
		refresh();
		const timer = setInterval(refresh, POLL_MS);
		const onFocus = () => document.visibilityState === "visible" && refresh();
		document.addEventListener("visibilitychange", onFocus);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", onFocus);
		};
	}, [refresh]);

	return { data, error, syncing, lastSyncedAt, refresh, save };
}
