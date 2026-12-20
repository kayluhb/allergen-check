import { useState, type FormEvent } from "react";

import { normalizeForMatch, splitIngredients } from "../../../src/core/normalize.ts";
import { allergenName } from "../../../src/core/presets.ts";
import type { Level, Match, Verdict } from "../../../src/core/types.ts";
import type { CheckWire } from "../../../src/sync/protocol.ts";
import { formatDate, SOURCE_LABEL, VERDICT, VERDICT_ORDER } from "./shared.ts";
import { now, type Data, type Store } from "./store.ts";

type Props = {
	store: Store;
	data: Data;
	selectedId: string | null;
	onSelect: (uid: string | null) => void;
};

export function History({ store, data, selectedId, onSelect }: Props) {
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<Verdict | "all">("all");

	const all = [...data.checks.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	const q = query.trim().toLowerCase();
	const shown = all.filter(
		(c) =>
			(filter === "all" || c.verdict === filter) &&
			(!q ||
				c.productName?.toLowerCase().includes(q) ||
				c.brand?.toLowerCase().includes(q) ||
				c.barcode?.includes(q)),
	);
	const selected = selectedId ? data.checks.get(selectedId) : undefined;

	return (
		<div className={`history ${selected ? "has-selection" : ""}`}>
			<section className="history-list" aria-label="Checks">
				<div className="history-tools">
					<input
						type="search"
						className="search"
						placeholder="Search product, brand or barcode"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
					<div className="chips" role="radiogroup" aria-label="Filter by result">
						{(["all", ...VERDICT_ORDER] as const).map((v) => (
							<button
								key={v}
								role="radio"
								aria-checked={filter === v}
								className={`chip ${filter === v ? "on" : ""}`}
								onClick={() => setFilter(v)}
							>
								{v !== "all" ? <span className={`dot v-${v}`} /> : null}
								{v === "all" ? `All ${all.length}` : VERDICT[v].short}
							</button>
						))}
					</div>
				</div>
				{shown.length === 0 ? (
					<p className="empty">
						{all.length === 0
							? "No checks yet. Scan, photograph or paste a product in the app, and it shows up here."
							: "No checks match."}
					</p>
				) : (
					<ul className="rows">
						{shown.map((c) => (
							<li key={c.uid}>
								<button
									className={`row ${c.uid === selectedId ? "selected" : ""}`}
									onClick={() => onSelect(c.uid)}
								>
									<span className={`verdict-bar v-${c.verdict}`} aria-hidden />
									<span className="row-body">
										<span className="row-title">{c.productName || "Unnamed product"}</span>
										<span className="row-meta">
											{[c.brand, formatDate(c.createdAt)].filter(Boolean).join(", ")}
										</span>
									</span>
									<span className={`pill v-${c.verdict}`}>{VERDICT[c.verdict].short}</span>
								</button>
							</li>
						))}
					</ul>
				)}
			</section>
			<section className="history-detail" aria-label="Check details">
				{selected ? (
					<CheckDetail
						key={selected.uid}
						check={selected}
						store={store}
						data={data}
						onClose={() => onSelect(null)}
					/>
				) : (
					<p className="empty">Pick a check to see its ingredients and what matched.</p>
				)}
			</section>
		</div>
	);
}

function groupByAllergen(matches: Match[]) {
	const groups = new Map<string, Match[]>();
	for (const m of matches) groups.set(m.allergen, [...(groups.get(m.allergen) ?? []), m]);
	return [...groups.entries()];
}

function MatchList({ title, level, matches }: { title: string; level: Level; matches: Match[] }) {
	if (matches.length === 0) return null;
	return (
		<div className="match-list">
			<h3>{title}</h3>
			{groupByAllergen(matches).map(([allergen, items]) => (
				<div key={allergen} className="match-group">
					<div className="match-allergen">{allergenName(allergen)}</div>
					<ul>
						{items.map((m, i) => (
							<li key={i}>
								<span className={`dot l-${level}`} />
								<span>
									{m.ingredient}
									{m.ingredient.toLowerCase() !== m.term.toLowerCase() ? (
										<span className="muted"> matches “{m.term}”</span>
									) : null}
								</span>
							</li>
						))}
					</ul>
				</div>
			))}
		</div>
	);
}

/** The ingredient list printed like a product label, with flagged ingredients marked in the verdict colours. */
function IngredientLabel({ check }: { check: CheckWire }) {
	const flagged = new Map<string, Level>();
	for (const s of check.gemini.suggestions) flagged.set(normalizeForMatch(s.ingredient), "check");
	for (const m of check.matches) {
		const key = normalizeForMatch(m.ingredient);
		if (flagged.get(key) !== "definite") flagged.set(key, m.level);
	}
	const parts = splitIngredients(check.ingredientsText);
	return (
		<figure className="label">
			<figcaption>Ingredients</figcaption>
			{parts.length === 0 ? (
				<p className="muted">No ingredient text.</p>
			) : (
				<p>
					{parts.map((p, i) => {
						const level = flagged.get(normalizeForMatch(p));
						return (
							<span key={i}>
								{level ? <mark className={`l-${level}`}>{p}</mark> : p}
								{i < parts.length - 1 ? ", " : "."}
							</span>
						);
					})}
				</p>
			)}
		</figure>
	);
}

function CheckDetail({
	check,
	store,
	data,
	onClose,
}: {
	check: CheckWire;
	store: Store;
	data: Data;
	onClose: () => void;
}) {
	const [editDraft, setEditDraft] = useState<{ productName: string; brand: string } | null>(null);

	/** Matches the app: a new name/brand applies to every check of the barcode and to future scans of it. */
	const rename = async (e: FormEvent) => {
		e.preventDefault();
		const productName = editDraft?.productName.trim() || null;
		const brand = editDraft?.brand.trim() || null;
		setEditDraft(null);
		if (productName === check.productName && brand === check.brand) return;
		const updatedAt = now();
		const checks = [...data.checks.values()]
			.filter((c) => c.uid === check.uid || (check.barcode && c.barcode === check.barcode))
			.map((c) => ({ ...c, productName, brand, updatedAt }));
		const product = check.barcode ? data.products.get(check.barcode) : undefined;
		await store
			.save({ checks, products: product ? [{ ...product, productName, brand, updatedAt }] : [] })
			.catch(() => {});
	};

	const remove = async () => {
		if (
			!confirm(
				`Delete this check of ${check.productName || "an unnamed product"}? It's removed from your phone too.`,
			)
		)
			return;
		onClose();
		await store.save({ deletedChecks: [check.uid] }).catch(() => {});
	};

	const definite = check.matches.filter((m) => m.level === "definite");
	const related = check.matches.filter((m) => m.level === "check");
	const v = VERDICT[check.verdict];

	return (
		<article className="detail">
			<button className="link back" onClick={onClose}>
				Back to list
			</button>
			<div className={`verdict v-${check.verdict}`}>
				<h2>{v.label}</h2>
				<p>{v.explain}</p>
			</div>

			<header className="product">
				{editDraft === null ? (
					<h1>
						<button
							className="rename"
							onClick={() =>
								setEditDraft({ productName: check.productName ?? "", brand: check.brand ?? "" })
							}
							title="Edit product"
						>
							{check.productName || "Unnamed product"}
							<span className="rename-hint">Edit</span>
						</button>
					</h1>
				) : (
					<form className="rename-form" onSubmit={rename}>
						<input
							value={editDraft.productName}
							onChange={(e) => setEditDraft({ ...editDraft, productName: e.target.value })}
							placeholder="Unnamed product"
							autoCapitalize="words"
							autoFocus
							aria-label="Product name"
						/>
						<input
							value={editDraft.brand}
							onChange={(e) => setEditDraft({ ...editDraft, brand: e.target.value })}
							placeholder="Brand (optional)"
							autoCapitalize="words"
							aria-label="Brand"
						/>
						<button className="button primary">Save</button>
						<button type="button" className="button" onClick={() => setEditDraft(null)}>
							Cancel
						</button>
						{check.barcode ? (
							<p className="hint">
								Applies to every check of this barcode, including future scans.
							</p>
						) : null}
					</form>
				)}
				{editDraft === null && check.brand ? <p className="brand-name">{check.brand}</p> : null}
				<p className="muted small">
					{formatDate(check.createdAt)}, {SOURCE_LABEL[check.source].toLowerCase()}
					{check.barcode ? `, barcode ${check.barcode}` : ""}
				</p>
			</header>

			<IngredientLabel check={check} />

			<MatchList title="Your allergens" level="definite" matches={definite} />
			<MatchList title="Related ingredients" level="check" matches={related} />

			{check.gemini.suggestions.length > 0 ? (
				<div className="match-list">
					<h3>Gemini suggests checking</h3>
					<ul>
						{check.gemini.suggestions.map((s, i) => (
							<li key={i}>
								<span className="dot l-check" />
								<span>
									<strong>{s.ingredient}</strong>{" "}
									<span className="muted">
										({allergenName(s.allergen)}): {s.reason}
									</span>
								</span>
							</li>
						))}
					</ul>
				</div>
			) : (
				<p className="muted small">
					{check.gemini.ran
						? "Gemini found nothing else to check."
						: "The AI review didn't run for this check."}
				</p>
			)}

			<p className="reminder">Always read the physical label before use.</p>
			<button className="button danger" onClick={remove}>
				Delete check
			</button>
		</article>
	);
}
