import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, parts without lyrics (e2e-browser-tests F.5). A part whose score has no words is sung on
// "ah", one syllable per note, and says so. The full lane's audio check (generation-audio-matches-score) hears it.

test("a part without lyrics is sung on 'ah' and says so @both", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.noLyrics);
    const parts = [1, 2, 3, 4].map((level) => `Piano - chord level ${level}/4`);
    await app.expectPartNames(parts);
    await app.waitAllReady(150_000);
    for (const part of parts) {
        await expect(app.noLyricsNote(part)).toBeVisible();
        const json = JSON.parse(await readFile((await (await app.downloadJson(part)).path())!, "utf8"));
        expect(json.lyrics, `${part}: generated lyrics`).toMatch(/^ah( ah)+$/);
        expect(await app.lyrics(part), `${part}: lyrics shown`).toBe(json.lyrics);
    }
    expect(errors).toEqual([]);
});

test("a part with lyrics shows no such note", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    await expect(app.noLyricsNote("Soprano")).toHaveCount(0);
});
