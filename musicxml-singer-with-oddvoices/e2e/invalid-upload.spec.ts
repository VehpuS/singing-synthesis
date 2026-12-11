import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, "A file that is not a score is reported" (e2e-browser-tests task 3.7, F.9). The fixture
// is well-formed XML with no score.

test("a file that is not MusicXML is reported to the user, without an uncaught error", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();

    await app.upload(FIXTURES.notMusicXml);

    await expect(page.getByRole("alert")).toHaveText("“not-musicxml.xml” is not a MusicXML score this app can read.");
    expect(await page.getByRole("heading", { name: /^Part \d+$/ }).count()).toBe(0);
    expect(errors).toEqual([]);
});

test("after a file that is not MusicXML, the current score stays and a valid score replaces it", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.chordExample);
    await app.waitAllReady();

    await app.upload(FIXTURES.notMusicXml);
    await expect(page.getByRole("alert")).toBeVisible();
    await app.expectPartNames(["Piano - chord level 1/3", "Piano - chord level 2/3", "Piano - chord level 3/3"]);

    await app.upload(FIXTURES.satbShort);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    await app.waitAllReady();
    expect(errors).toEqual([]);
});
