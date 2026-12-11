import { defineConfig, devices, type Project } from "@playwright/test";

import { VIEWPORTS } from "./viewports";

// Full lane: a production build (real oddvoices WebAssembly and voices) served by `vite preview`. Run it with
// `npm run e2e:full`, which first checks the prerequisites (scripts/check-full-lane.mjs) and builds into dist-e2e/
// (git-ignored, so the tracked dist/ is left alone). Runs scenarios tagged @full or @both, in Chromium. Synthesis is
// slow on CI runners, so tests get a generous timeout.

const PORT = 4174;
const VIEWPORT_NAMES = ["desktop", "phone-portrait"] as const;

const projects: Project[] = VIEWPORT_NAMES.map((viewport) => {
    const { width, height, isMobile, hasTouch } = VIEWPORTS[viewport];
    return {
        name: `full-chromium-${viewport}`,
        use: { ...devices["Desktop Chrome"], viewport: { width, height }, isMobile, hasTouch, deviceScaleFactor: 1 },
    };
});

export default defineConfig({
    testDir: ".",
    testMatch: "**/*.spec.ts",
    // @full: needs real synthesis. @both: runs in both lanes.
    grep: /@full|@both/,
    // @nightly scenarios need extra voices (cicada), which only the nightly run fetches: set E2E_NIGHTLY=1 there.
    grepInvert: process.env.E2E_NIGHTLY ? undefined : /@nightly/,
    timeout: 180_000,
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: 0,
    reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "../playwright-report" }]] : "list",
    outputDir: "../test-results/e2e-full",
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: process.env.CI ? "retain-on-failure" : "off",
        // A blocked control fails fast as an error (which test.fail can expect), not as a test timeout. Waits for
        // generation pass their own timeouts.
        actionTimeout: 15_000,
    },
    projects,
    webServer: {
        command: `npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        // Playwright runs this from the config's folder; Vite must run from the app root.
        cwd: "..",
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
    },
});
