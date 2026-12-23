import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, "Every part's audio is generated" › Deployed under a base path. Runs only in the
// full-chromium-base-path project: a build with `--base /singing-synthesis/`, served under that path as on GitHub
// Pages. The deploy workflow runs it on its own Pages build (`--grep @deploy`).

const BASE_PATH = "/singing-synthesis/";

test("under /singing-synthesis/ every part generates, loading voice and WebAssembly from that path @full @deploy", async ({
    page,
    baseURL,
}) => {
    const errors = collectPageErrors(page);
    const origin = new URL(baseURL!).origin;
    const requested: string[] = [];
    page.on("request", (request) => {
        const url = new URL(request.url());
        // Generated audio is played from blob: URLs, which share the page's origin but are not server requests.
        if (url.protocol !== "blob:" && url.origin === origin) requested.push(url.pathname);
    });
    page.on("worker", (worker) => requested.push(new URL(worker.url()).pathname));

    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    await app.waitAllReady(150_000);

    expect(
        requested.filter((path) => !path.startsWith(BASE_PATH)),
        "requests outside the base path"
    ).toEqual([]);
    expect(requested).toContain(`${BASE_PATH}voices/air.voice`);
    expect(
        requested.some((path) => /^\/singing-synthesis\/assets\/oddvoices_wasm-[\w-]+\.wasm$/.test(path)),
        "wasm"
    ).toBe(true);
    expect(
        requested.some((path) => /^\/singing-synthesis\/assets\/oddvoices_wasm-[\w-]+\.data$/.test(path)),
        "data"
    ).toBe(true);
    expect(errors).toEqual([]);
});

// multitrack-web-audio-playback F.8: the deployed build says which commit it is, under the base path, and About agrees.
test("under /singing-synthesis/ version.json names this build, as About does @full @deploy", async ({ page }) => {
    const errors = collectPageErrors(page);
    const response = await page.request.get(`${BASE_PATH}version.json`);
    expect(response.ok(), "version.json is served").toBe(true);
    const served = (await response.json()) as { commit: string; builtAt: string };
    expect(served.commit).toMatch(/^[0-9a-f]{7}$/);
    expect(Number.isNaN(Date.parse(served.builtAt))).toBe(false);

    const app = new AppPage(page);
    await app.open();
    expect(await app.aboutBuild()).toMatch(new RegExp(`^Version ${served.commit}, built `));
    expect(errors).toEqual([]);
});
