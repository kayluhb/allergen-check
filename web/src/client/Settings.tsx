import { DEFAULT_MODEL, FALLBACK_MODEL, MODEL_OPTIONS } from "../../../src/services/gemini.ts";
import { FRAGRANCE_KEY, MODEL_KEY } from "./shared.ts";
import { now, type Data, type Store } from "./store.ts";

const FRAGRANCE_HELP =
	"Flags fragrance cross-reactors (such as balsam of Peru and cinnamates) as 'check' for allergens that list them, like propolis. Ask your dermatologist whether you need these.";

export function Settings({ store, data }: { store: Store; data: Data }) {
	const fragranceOn = data.settings.get(FRAGRANCE_KEY)?.value !== "false";
	const model = data.settings.get(MODEL_KEY)?.value.trim() || DEFAULT_MODEL;
	const options = MODEL_OPTIONS.some((o) => o.id === model)
		? MODEL_OPTIONS
		: [...MODEL_OPTIONS, { id: model, label: `${model} (saved earlier)` }];

	const set = (key: string, value: string) =>
		store.save({ settings: [{ key, value, updatedAt: now() }] }).catch(() => {});

	return (
		<div className="settings">
			<div className="page-head">
				<h1>Settings</h1>
				<p className="muted">
					These apply on your phone too. Your Gemini API key stays on the phone and isn't synced.
				</p>
			</div>

			<section className="panel">
				<label className="toggle-row">
					<span>
						<strong>Fragrance cross-reactors</strong>
						<span className="muted small">{FRAGRANCE_HELP}</span>
					</span>
					<input
						type="checkbox"
						role="switch"
						checked={fragranceOn}
						onChange={(e) => set(FRAGRANCE_KEY, String(e.target.checked))}
					/>
				</label>
			</section>

			<section className="panel">
				<header className="panel-head">
					<h2>AI model</h2>
				</header>
				<fieldset className="radios">
					<legend className="muted small">
						If the chosen model is busy or slow, the app tries {FALLBACK_MODEL} once.
					</legend>
					{options.map((o) => (
						<label key={o.id}>
							<input
								type="radio"
								name="model"
								checked={o.id === model}
								onChange={() => set(MODEL_KEY, o.id)}
							/>
							{o.label}
						</label>
					))}
				</fieldset>
			</section>
		</div>
	);
}
