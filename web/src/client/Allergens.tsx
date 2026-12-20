import { useState, type FormEvent } from "react";

import { ALLERGEN_PRESETS, allergenName, presetTerms } from "../../../src/core/presets.ts";
import type { Level } from "../../../src/core/types.ts";
import type { TermWire } from "../../../src/sync/protocol.ts";
import { LEVEL_LABEL } from "./shared.ts";
import { now, type Data, type Store } from "./store.ts";

const LEVELS: Level[] = ["definite", "check"];

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const newTerm = (t: Omit<TermWire, "uid" | "updatedAt">): TermWire => ({
	...t,
	uid: crypto.randomUUID().replaceAll("-", ""),
	updatedAt: now(),
});

function AddTermForm({
	allergen,
	terms,
	onAdd,
}: {
	allergen?: string;
	terms: TermWire[];
	onAdd: (t: TermWire) => void;
}) {
	const [allergenDraft, setAllergenDraft] = useState(allergen ?? "");
	const [term, setTerm] = useState("");
	const [level, setLevel] = useState<Level>("definite");
	const [error, setError] = useState<string | null>(null);

	const submit = (e: FormEvent) => {
		e.preventDefault();
		const a = allergenDraft.trim().toLowerCase();
		const t = term.trim();
		if (terms.some((x) => x.allergen === a && x.term.toLowerCase() === t.toLowerCase())) {
			return setError(`“${t}” is already on the ${allergenName(a)} list.`);
		}
		onAdd(newTerm({ allergen: a, term: t, level, requiresFragranceToggle: false }));
		setTerm("");
		setError(null);
	};

	return (
		<form className="add-term" onSubmit={submit}>
			{allergen ? null : (
				<input
					value={allergenDraft}
					onChange={(e) => setAllergenDraft(e.target.value)}
					placeholder="Allergen, for example nickel"
					aria-label="Allergen"
				/>
			)}
			<input
				value={term}
				onChange={(e) => setTerm(e.target.value)}
				placeholder="Ingredient name to flag"
				aria-label="Ingredient name"
			/>
			<select value={level} onChange={(e) => setLevel(e.target.value as Level)} aria-label="Level">
				<option value="definite">Definite (red)</option>
				<option value="check">Check (amber)</option>
			</select>
			<button className="button primary" disabled={!term.trim() || !allergenDraft.trim()}>
				Add term
			</button>
			{error ? <p className="error">{error}</p> : null}
		</form>
	);
}

export function Allergens({ store, data }: { store: Store; data: Data }) {
	const [addingTo, setAddingTo] = useState<string | null>(null);
	const terms = [...data.terms.values()].sort((a, b) => a.term.localeCompare(b.term));
	const allergens = [...new Set(terms.map((t) => t.allergen))].sort((a, b) =>
		allergenName(a).localeCompare(allergenName(b)),
	);
	const library = ALLERGEN_PRESETS.filter((p) => !allergens.includes(p.id));

	const save = (changes: Parameters<Store["save"]>[0]) => {
		store.save(changes).catch(() => {});
	};

	/** Promoting is always safe; demoting a definite term turns future red results amber, so confirm it. */
	const toggle = (t: TermWire) => {
		const level: Level = t.level === "definite" ? "check" : "definite";
		if (
			level === "check" &&
			!confirm(
				`Make “${t.term}” a Check term? Products containing it will show amber instead of red.`,
			)
		)
			return;
		save({ terms: [{ ...t, level, updatedAt: now() }] });
	};

	const remove = (t: TermWire) => {
		if (!confirm(`Remove “${t.term}”? The app won't flag it anymore.`)) return;
		save({ deletedTerms: [t.uid] });
	};

	const removeAllergen = (allergen: string) => {
		const name = allergenName(allergen);
		const allergenTerms = terms.filter((t) => t.allergen === allergen);
		if (
			!confirm(
				`Remove ${name}? This removes all ${allergenTerms.length} ${allergenTerms.length === 1 ? "term" : "terms"} under ${name}.`,
			)
		)
			return;
		if (addingTo === allergen) setAddingTo(null);
		save({ deletedTerms: allergenTerms.map((t) => t.uid) });
	};

	return (
		<div className="allergens">
			<div className="page-head">
				<h1>Allergen list</h1>
				<p className="muted">
					Definite terms turn a result red. Check terms turn it amber. End a term with * to match
					inside longer words, so “lanol*” matches “Lanolinalkohol”. Changes reach your phone the
					next time it syncs. Old results aren't re-checked automatically.
				</p>
			</div>

			{allergens.length === 0 ? (
				<p className="empty">
					No allergens yet. Add yours from the library below, or add your own.
				</p>
			) : null}

			{allergens.map((allergen) => (
				<section key={allergen} className="panel">
					<header className="panel-head">
						<h2>{capitalize(allergenName(allergen))}</h2>
						<div className="panel-actions">
							<button
								className="link"
								onClick={() => setAddingTo(addingTo === allergen ? null : allergen)}
							>
								{addingTo === allergen ? "Done" : "Add term"}
							</button>
							<button
								className="remove"
								onClick={() => removeAllergen(allergen)}
								aria-label={`Remove ${allergenName(allergen)}`}
							>
								Remove
							</button>
						</div>
					</header>
					{addingTo === allergen ? (
						<AddTermForm allergen={allergen} terms={terms} onAdd={(t) => save({ terms: [t] })} />
					) : null}
					<ul className="terms">
						{LEVELS.flatMap((level) =>
							terms.filter((t) => t.allergen === allergen && t.level === level),
						).map((t) => (
							<li key={t.uid}>
								<span className="term">
									{t.term}
									{t.requiresFragranceToggle ? (
										<span className="muted small"> only when fragrance cross-reactors are on</span>
									) : null}
								</span>
								<button
									className={`level l-${t.level}`}
									onClick={() => toggle(t)}
									title="Switch between Definite and Check"
								>
									{LEVEL_LABEL[t.level]}
								</button>
								<button
									className="remove"
									onClick={() => remove(t)}
									aria-label={`Remove ${t.term}`}
								>
									Remove
								</button>
							</li>
						))}
					</ul>
				</section>
			))}

			<section className="panel">
				<header className="panel-head">
					<h2>Add your own allergen</h2>
				</header>
				<AddTermForm terms={terms} onAdd={(t) => save({ terms: [t] })} />
			</section>

			{library.length > 0 ? (
				<section className="panel">
					<header className="panel-head">
						<h2>Library</h2>
					</header>
					<p className="muted small panel-note">
						Starting points from common patch-test allergens. Edit them with your dermatologist's
						advice.
					</p>
					<ul className="library">
						{library.map((p) => (
							<li key={p.id}>
								<span>{p.name}</span>
								<button
									className="link"
									onClick={() =>
										save({ terms: presetTerms([p.id]).map(({ id: _id, ...t }) => newTerm(t)) })
									}
								>
									Add
								</button>
							</li>
						))}
					</ul>
				</section>
			) : null}
		</div>
	);
}
