import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { axeViolations } from "./helpers/axe";
import { collectPageErrors } from "./helpers/page-errors";
import { MIN_TARGET } from "./helpers/targets";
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
    const control = (await app.versesControl.boundingBox())!;
    expect(control.height).toBeGreaterThanOrEqual(MIN_TARGET);
    // Above the part, inside the screen, and no wider than the part's card.
    const card = (await app.part("Voice").boundingBox())!;
    expect(control.y + control.height).toBeLessThanOrEqual(card.y);
    expect(control.x).toBeGreaterThanOrEqual(card.x - 1);
    expect(control.x + control.width).toBeLessThanOrEqual(card.x + card.width + 1);
    expect(await axeViolations(page)).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`verses-${testInfo.project.name}.png`) });

    await app.versesControl.click();
    const options = page.getByRole("option");
    await expect(options).toHaveText(["All, one after another", "Verse 1", "Verse 2"]);
    // Once the menu has grown to its full size.
    for (const option of await options.all())
        await expect.poll(async () => (await option.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET);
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
