/// <reference types="vitest" />
import { defineConfig, type Plugin } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react-swc";

const REAL_SYNTHESIS_CLIENT = "/src/oddvoices/oddvoicesClient.ts";
const FAKE_SYNTHESIS_CLIENT = "/src/oddvoices/fakeOddvoicesClient.ts";

/**
 * In `vite --mode e2e` (the browser tests' fast lane), resolve every import of the real oddvoices
 * client to the fake one, so the app runs without voice files, WebAssembly or the worker.
 */
const fakeSynthesisInE2eMode = (): Plugin => ({
    name: "fake-synthesis-in-e2e-mode",
    enforce: "pre",
    async resolveId(source, importer, options) {
        if (!importer || !source.includes("oddvoicesClient")) {
            return null;
        }
        const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
        const id = resolved?.id.replace(/\\/g, "/");
        return id?.endsWith(REAL_SYNTHESIS_CLIENT) ? id.slice(0, -REAL_SYNTHESIS_CLIENT.length) + FAKE_SYNTHESIS_CLIENT : null;
    },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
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
}));
