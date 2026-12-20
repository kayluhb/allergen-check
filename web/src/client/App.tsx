import { useCallback, useEffect, useState, type FormEvent } from "react";

import { emptyChanges } from "../../../src/sync/protocol.ts";
import { Allergens } from "./Allergens.tsx";
import { History } from "./History.tsx";
import { Products } from "./Products.tsx";
import { Settings } from "./Settings.tsx";
import { getToken, postSync, setToken, Unauthorized, useStore } from "./store.ts";

const TABS = [
	{ id: "history", label: "History" },
	{ id: "allergens", label: "Allergen list" },
	{ id: "products", label: "Products" },
	{ id: "settings", label: "Settings" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** `#history/<uid>` opens a check; the rest of the hash picks the tab. */
function useHashRoute(): [Tab, string | null, (tab: Tab, id?: string | null) => void] {
	const read = () => {
		const [tab, id] = location.hash.replace(/^#\/?/, "").split("/");
		return [TABS.some((t) => t.id === tab) ? (tab as Tab) : "history", id || null] as const;
	};
	const [route, setRoute] = useState(read);
	useEffect(() => {
		const onHash = () => setRoute(read());
		window.addEventListener("hashchange", onHash);
		return () => window.removeEventListener("hashchange", onHash);
	}, []);
	const go = useCallback((tab: Tab, id?: string | null) => {
		location.hash = id ? `${tab}/${id}` : tab;
	}, []);
	return [route[0], route[1], go];
}

function SignIn({ onSignIn }: { onSignIn: (token: string) => void }) {
	const [draft, setDraft] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	const submit = async (e: FormEvent) => {
		e.preventDefault();
		setBusy(true);
		setError(null);
		try {
			await postSync(draft.trim(), 0, emptyChanges());
			onSignIn(draft.trim());
		} catch (err) {
			setError(err instanceof Unauthorized ? err.message : "Couldn't reach the server. Try again.");
		} finally {
			setBusy(false);
		}
	};

	return (
		<main className="signin">
			<form onSubmit={submit} className="signin-card">
				<h1>Allergen Check</h1>
				<p className="muted">
					Paste the access token you set up for this site. It's the same one you entered in the app
					under Settings.
				</p>
				<label className="field">
					<span>Access token</span>
					<input
						type="password"
						value={draft}
						onChange={(e) => setDraft(e.target.value)}
						autoFocus
						autoComplete="current-password"
					/>
				</label>
				{error ? <p className="error">{error}</p> : null}
				<button className="button primary" disabled={!draft.trim() || busy}>
					{busy ? "Checking…" : "Sign in"}
				</button>
			</form>
		</main>
	);
}

function Shell({ token, onSignOut }: { token: string; onSignOut: () => void }) {
	const store = useStore(token, onSignOut);
	const [tab, id, go] = useHashRoute();
	const { data, error, syncing, lastSyncedAt } = store;

	return (
		<div className="shell">
			<header className="topbar">
				<a href="#history" className="brand">
					Allergen Check
				</a>
				<nav className="tabs" aria-label="Sections">
					{TABS.map((t) => (
						<a
							key={t.id}
							href={`#${t.id}`}
							className="tab"
							aria-current={t.id === tab ? "page" : undefined}
						>
							{t.label}
						</a>
					))}
				</nav>
				<div className="sync-state">
					<button
						className="link"
						onClick={store.refresh}
						disabled={syncing}
						title="Fetch the latest from your phone"
					>
						{syncing
							? "Syncing…"
							: lastSyncedAt
								? `Updated ${lastSyncedAt.toLocaleTimeString(undefined, { timeStyle: "short" })}`
								: "Refresh"}
					</button>
					<button className="link" onClick={onSignOut}>
						Sign out
					</button>
				</div>
			</header>
			{error ? (
				<div className="banner" role="alert">
					{error} Your last change may not have been saved.
				</div>
			) : null}
			<main className="content">
				{!data ? (
					<p className="muted loading">Loading your data…</p>
				) : tab === "history" ? (
					<History
						store={store}
						data={data}
						selectedId={id}
						onSelect={(uid) => go("history", uid)}
					/>
				) : tab === "allergens" ? (
					<Allergens store={store} data={data} />
				) : tab === "products" ? (
					<Products store={store} data={data} />
				) : (
					<Settings store={store} data={data} />
				)}
			</main>
		</div>
	);
}

export function App() {
	const [token, setTokenState] = useState(getToken);
	const signIn = (t: string) => {
		setToken(t);
		setTokenState(t);
	};
	const signOut = useCallback(() => {
		setToken(null);
		setTokenState(null);
	}, []);
	return token ? <Shell token={token} onSignOut={signOut} /> : <SignIn onSignIn={signIn} />;
}
