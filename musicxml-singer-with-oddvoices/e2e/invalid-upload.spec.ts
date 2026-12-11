import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Uploading a file that is not MusicXML (well-formed XML, no score). No requirement covers this yet; these record
// today's behavior (task 3.7): the converter throws an uncaught "Could not find part-list", nothing is shown, and the
// app stays usable. Telling the user is follow-up F.9 in openspec/changes/e2e-browser-tests/tasks.md.

test("after a file that is not MusicXML, the app shows no parts and still accepts a score", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();

    await app.upload(FIXTURES.notMusicXml);

    await expect.poll(() => errors).toEqual(["page error: Could not find part-list"]);
    expect(await page.getByRole("heading", { name: /^Part \d+$/ }).count()).toBe(0);
    await app.upload(FIXTURES.satbShort);
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    await app.waitAllReady();
});

test("a file that is not MusicXML is reported to the user, without an uncaught error", async ({ page }) => {
    test.fail(true, "today the error is uncaught and nothing is shown (F.9)");
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();

    await app.upload(FIXTURES.notMusicXml);

    await expect(page.getByRole("alert")).toBeVisible();
    expect(errors).toEqual([]);
});
