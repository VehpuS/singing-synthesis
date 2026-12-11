import { defineConfig, devices, type Project } from "@playwright/test";

import { VIEWPORTS } from "./viewports";

// Full lane: the production build (`npm run build`, real oddvoices WebAssembly and voices) served
// by `vite preview`. Runs only scenarios tagged @full, in Chromium. Synthesis is slow on CI
// runners, so tests get a generous timeout. The prerequisite check comes with task 3.1.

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
    grep: /@full/,
    timeout: 180_000,
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: 0,
    reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "../playwright-report" }]] : "list",
    outputDir: "../test-results/e2e-full",
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: process.env.CI ? "retain-on-failure" : "off",
    },
    projects,
    webServer: {
        command: `npx vite preview --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        // Playwright runs this from the config's folder; Vite must run from the app root.
        cwd: "..",
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
    },
});
