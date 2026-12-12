/// <reference types="vitest" />
import { defineConfig, loadEnv, type Plugin } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react-swc";

/** The real synthesis clients and the fakes `vite --mode e2e` swaps in for them. */
const FAKE_SYNTHESIS_CLIENTS: Array<[real: string, fake: string]> = [
    ["/src/oddvoices/oddvoicesClient.ts", "/src/oddvoices/fakeOddvoicesClient.ts"],
    ["/src/sinsy/sinsyClient.ts", "/src/sinsy/fakeSinsyClient.ts"],
];

/**
 * In `vite --mode e2e` (the browser tests' fast lane), resolve every import of a real synthesis client (oddvoices
 * or Sinsy) to its fake, so the app runs without voice files, WebAssembly or the workers.
 */
const fakeSynthesisInE2eMode = (): Plugin => ({
    name: "fake-synthesis-in-e2e-mode",
    enforce: "pre",
    async resolveId(source, importer, options) {
        if (!importer || !/(oddvoicesClient|sinsyClient)/.test(source)) {
            return null;
        }
        const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
        const id = resolved?.id.replace(/\\/g, "/");
        if (!id) return null;
        const swap = FAKE_SYNTHESIS_CLIENTS.find(([real]) => id.endsWith(real));
        return swap ? id.slice(0, -swap[0].length) + swap[1] : null;
    },
});

/** Used when a mode has no .env file setting VITE_APP_TITLE, so the page never shows the raw placeholder. */
const DEFAULT_APP_TITLE = "MusicXML Singer with Odd Voices";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
    if (!loadEnv(mode, process.cwd(), "VITE_").VITE_APP_TITLE) {
        // Only when nothing sets it: a value already in process.env would win over the .env files.
        process.env.VITE_APP_TITLE = DEFAULT_APP_TITLE;
    }
    return {
        plugins: [react(), ...(mode === "e2e" ? [fakeSynthesisInE2eMode()] : [])],
        test: {
            environment: "jsdom",
            globals: true,
            setupFiles: "./src/tests/setup.ts",
            // Playwright scenarios run with `npm run e2e`, not Vitest.
            exclude: [...configDefaults.exclude, "e2e/**/*.spec.ts"],
        },
        worker: {
            // The oddvoices worker imports an ES module, so the worker bundle must be an ES module too.
            format: "es",
        },
        optimizeDeps: {
            exclude: ["@rollup/browser"],
        },
    };
});
