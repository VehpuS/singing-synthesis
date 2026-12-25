import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { axeViolations } from "./helpers/axe";
import { collectPageErrors } from "./helpers/page-errors";
import { targetProblems } from "./helpers/targets";
import { AppPage } from "./pages/app";

// Spec: score-verses, "Repeats sung in full" and "Choosing the verses" (sing-repeats-and-verses 2.3, fast lane). A
// score with a repeat is as long as it sounds, each time through with its own verse, and "Verses" sings one instead.

test("a repeat is sung with both verses, and one verse can be chosen", async ({ page }, testInfo) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.twoVerses);
    await app.waitAllReady();

    await expect(app.versesControl).toContainText("All, one after another");
    expect(await app.duration()).toBeCloseTo(10, 0);
    expect(await app.lyrics("Voice")).toBe("love comes home hope stays on now");
    expect(await targetProblems(page)).toEqual([]);
    expect(await axeViolations(page)).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`verses-${testInfo.project.name}.png`) });

    await app.versesControl.click();
    await expect(page.getByRole("option")).toHaveText(["All, one after another", "Verse 1", "Verse 2"]);
    expect(await targetProblems(page, { within: '[role="listbox"]' })).toEqual([]);
    await page.keyboard.press("Escape");

    await app.setVolume("Voice", 50);
    const gain = await app.partGain("Voice");
    await app.chooseVerses("Verse 2");
    await expect(app.versesControl).toContainText("Verse 2");
    await expect.poll(() => app.duration()).toBeCloseTo(6, 0);
    expect(await app.lyrics("Voice")).toBe("hope stays on now");
    // Changing the verses is not a new score: the mix stays.
    expect(gain).toBeLessThan(1);
    await app.waitReady("Voice");
    await expect.poll(() => app.partGain("Voice")).toBeCloseTo(gain!, 2);
    expect(errors).toEqual([]);
});

test("edited lyrics are replaced only after the user agrees", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.twoVerses);
    await app.waitAllReady();
    await app.editLyrics("Voice", "la la la la la la la");
    await app.waitReady("Voice");

    await app.chooseVerses("Verse 1");
    await expect(app.replaceLyricsDialog).toBeVisible();
    await app.replaceLyricsDialog.getByRole("button", { name: "Keep my lyrics", exact: true }).click();
    await expect(app.replaceLyricsDialog).toBeHidden();
    await expect(app.versesControl).toContainText("All, one after another");
    expect(await app.lyrics("Voice")).toBe("la la la la la la la");

    await app.chooseVerses("Verse 1");
    await app.replaceLyricsDialog.getByRole("button", { name: "Change verses", exact: true }).click();
    await expect(app.versesControl).toContainText("Verse 1");
    await expect.poll(() => app.duration()).toBeCloseTo(6, 0);
    // The second ending has words only for the second verse, so once through sings the first ending.
    expect(await app.lyrics("Voice")).toBe("love comes home now");
    expect(errors).toEqual([]);
});

test("a score with one verse has no Verses control", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    await expect(app.versesControl).toHaveCount(0);
});
