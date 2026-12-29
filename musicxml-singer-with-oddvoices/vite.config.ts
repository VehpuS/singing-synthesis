/// <reference types="vitest" />
import { defineConfig, loadEnv, type Plugin } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react-swc";

import { transformIndexHtml } from "./src/agentDocs/indexHtml";
import { APP_NAME } from "./src/appName";
import { VERSION_FILE, readBuildInfo, type BuildInfo } from "./src/version/buildInfo";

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

/**
 * Adds what readers that don't run the app need to index.html: a plain-HTML description in #root (React replaces
 * it), JSON-LD and links to the agent docs (openspec/changes/agent-access, task 2.1). "post", so Vite leaves the
 * relative links alone: they point into public/ and resolve against the page in any base path.
 */
const agentDocsHtml = (): Plugin => ({
    name: "agent-docs-html",
    transformIndexHtml: { order: "post", handler: (html) => transformIndexHtml(html) },
});

/**
 * Writes `version.json` next to index.html, saying which build this is (multitrack-web-audio-playback F.8): an open
 * page fetches it to learn that a newer build is out.
 */
const versionFile = (build: BuildInfo): Plugin => ({
    name: "version-file",
    apply: "build",
    generateBundle() {
        this.emitFile({ type: "asset", fileName: VERSION_FILE, source: `${JSON.stringify(build)}\n` });
    },
});

/** Used when a mode has no .env file setting VITE_APP_TITLE, so the page never shows the raw placeholder. */
const DEFAULT_APP_TITLE = APP_NAME;

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => {
    if (!loadEnv(mode, process.cwd(), "VITE_").VITE_APP_TITLE) {
        // Only when nothing sets it: a value already in process.env would win over the .env files.
        process.env.VITE_APP_TITLE = DEFAULT_APP_TITLE;
    }
    // A development server and the unit tests are "dev": they never ask whether a newer build is out.
    const build: BuildInfo = command === "build" ? readBuildInfo() : { commit: "dev", builtAt: new Date(0).toISOString() };
    return {
        define: { __APP_BUILD__: JSON.stringify(build) },
        plugins: [
            react(),
            agentDocsHtml(),
            versionFile(build),
            ...(mode === "e2e" ? [fakeSynthesisInE2eMode()] : []),
        ],
        test: {
            environment: "jsdom",
            globals: true,
            setupFiles: "./src/tests/setup.ts",
            // Playwright scenarios run with `npm run e2e`, not Vitest.
            exclude: [...configDefaults.exclude, "e2e/**/*.spec.ts"],
            // The converter logs every note, which buried the results in CI under 300,000 lines. Warnings and errors
            // still show, and re-running the job with GitHub's "Enable debug logging" shows everything.
            onConsoleLog: (_log: string, type: "stdout" | "stderr") =>
                process.env.CI && process.env.RUNNER_DEBUG !== "1" && type === "stdout" ? false : undefined,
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
