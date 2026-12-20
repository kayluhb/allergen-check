import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig(async () => ({
	plugins: [
		cloudflareTest({
			config: true,
			miniflare: {
				bindings: {
					SYNC_TOKEN: "test-token",
					TEST_MIGRATIONS: await readD1Migrations("migrations"),
				},
			},
		}),
	],
}));
