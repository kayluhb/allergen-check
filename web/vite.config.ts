import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
	plugins: [react(), cloudflare()],
	// The site shares the sync format, presets and matching helpers with the app in ../src.
	server: { fs: { allow: [".."] } },
	fmt: { useTabs: true },
	lint: {
		// Type errors come from `npm run typecheck`, which checks the Worker and the browser code with their own tsconfigs.
		options: { typeAware: true },
	},
});
