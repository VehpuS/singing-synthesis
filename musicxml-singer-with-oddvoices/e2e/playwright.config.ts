import { defineConfig, devices, type Project } from "@playwright/test";

import { VIEWPORTS, type ViewportName } from "./viewports";

// Fast lane: the app in `vite --mode e2e`, where synthesis is faked (one tone per part), so no
// voice files or WebAssembly are needed. Runs every scenario not tagged @full, in Chromium and
// WebKit at the three reference viewports. The full lane is e2e/playwright.full.config.ts.

const PORT = 4173;
const BROWSERS = { chromium: devices["Desktop Chrome"], webkit: devices["Desktop Safari"] } as const;

const projects: Project[] = Object.entries(BROWSERS).flatMap(([browser, device]) =>
    (Object.keys(VIEWPORTS) as ViewportName[]).map((viewport) => {
        const { width, height, isMobile, hasTouch } = VIEWPORTS[viewport];
        return {
            name: `${browser}-${viewport}`,
            use: {
                ...device,
                viewport: { width, height },
                // Firefox has no isMobile; Chromium and WebKit both support it.
                isMobile,
                hasTouch,
                deviceScaleFactor: 1,
            },
        };
    })
);

export default defineConfig({
    testDir: ".",
    testMatch: "**/*.spec.ts",
    grepInvert: /@full/,
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    // In CI: "github" marks failures on the pull request, and scripts/ci/test-summary.mjs reads the JSON report.
    reporter: process.env.CI
        ? [
              ["list"],
              ["github"],
              ["html", { open: "never", outputFolder: "../playwright-report" }],
              ["json", { outputFile: "../test-results/e2e-fast.json" }],
          ]
        : "list",
    outputDir: "../test-results/e2e",
    use: {
        baseURL: `http://localhost:${PORT}`,
        // No click or fill should take long with fake synthesis; a blocked one fails as an error.
        actionTimeout: 10_000,
        trace: process.env.CI ? "retain-on-failure" : "off",
    },
    projects,
    webServer: {
        command: `npx vite --mode e2e --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        // Playwright runs this from the config's folder; Vite must run from the app root.
        cwd: "..",
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
    },
});
