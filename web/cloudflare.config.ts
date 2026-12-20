import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

export default defineConfig({
	accountId: "418bdaf3bc63423ba5bedf617d9584e1",
	worker: {
		name: "allergen-check",
		compatibilityDate: "2026-12-16",
		entrypoint,
		assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*"] },
		observability: { enabled: true, traces: { enabled: true } },
		env: {
			DB: bindings.d1({ id: "7e7da135-1f78-4554-965f-e71fc348dd41", name: "allergen-check" }),
			SYNC_TOKEN: bindings.secret(),
		},
	},
});
