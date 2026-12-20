import type { Level, Source, Verdict } from "../../../src/core/types.ts";

export const VERDICT: Record<Verdict, { label: string; short: string; explain: string }> = {
	contains: {
		label: "Contains your allergen",
		short: "Contains",
		explain: "At least one of your allergens is in this ingredient list.",
	},
	check: {
		label: "Check these",
		short: "Check",
		explain: "Some ingredients are related to your allergens. Look them over before using this.",
	},
	unknown: {
		label: "Can't tell",
		short: "Can't tell",
		explain: "The ingredient list looks empty or cut off, so this result is incomplete.",
	},
	clear: {
		label: "No matches found",
		short: "No matches",
		explain:
			"None of your listed allergen names appear in this ingredient list. That doesn't guarantee it's safe.",
	},
};

export const VERDICT_ORDER: Verdict[] = ["contains", "check", "unknown", "clear"];

export const SOURCE_LABEL: Record<Source, string> = {
	barcode: "Scanned barcode",
	photo: "Label photo",
	text: "Pasted text",
};

export const LEVEL_LABEL: Record<Level, string> = { definite: "Definite", check: "Check" };

export const formatDate = (iso: string) =>
	new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export const FRAGRANCE_KEY = "fragrance_on";
export const MODEL_KEY = "gemini_model";
