import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: agent-discovery, "A skills-only plugin for agent stores": the privacy page says the browser fetches the app's
// files, voices and language data from the site alone (openspec/changes/agent-access, task 4.5). This keeps that true.

test("loading, singing and playing a score fetches nothing from another host", async ({ page, baseURL }) => {
    const elsewhere: string[] = [];
    const origin = new URL(baseURL!).origin;
    page.on("request", (request) => {
        const url = new URL(request.url());
        if (/^https?:$/.test(url.protocol) && url.origin !== origin) elsewhere.push(request.url());
    });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    await app.play();
    await app.pause();
    expect(elsewhere).toEqual([]);
});
