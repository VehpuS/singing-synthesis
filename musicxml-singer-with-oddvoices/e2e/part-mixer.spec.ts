import { expect, test, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { targetProblems } from "./helpers/targets";
import { AppPage } from "./pages/app";

// Spec: part-cards, "Mixer controls per part" (accessible-part-mixer-controls 3.4): each part's Mute, Solo and volume,
// named by the part, drive the playback mix (effective gains from the engine's diagnostics); the other cards say
// "Silenced by solo" and stay operable; the controls are full targets; in phone portrait the slider has its own row.

const PARTS = ["Soprano", "Alto", "Tenor", "Bass"];

test("solo, mute and volume per part drive the mix, and the cards say what is silenced", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    for (const part of PARTS) expect(await app.partStatus(part), part).toBe("");

    await app.solo("Alto");
    expect(await app.isPressed("Alto", "Solo")).toBe(true);
    for (const part of PARTS) {
        expect(await app.partGain(part), part).toBe(part === "Alto" ? 1 : 0);
        expect(await app.partStatus(part), part).toBe(part === "Alto" ? "Solo" : "Silenced by solo");
    }
    // Silenced parts stay operable (spec: Other parts dimmed by solo).
    await expect(app.mixToggle("Tenor", "Solo")).toBeEnabled();
    await expect(app.volumeSlider("Tenor")).toBeEnabled();

    await app.solo("Alto");
    await app.mute("Bass");
    expect(await app.partStatus("Bass")).toBe("Muted");
    expect(await app.partGain("Bass")).toBe(0);
    expect(await app.partGain("Tenor")).toBe(1);

    await app.setVolume("Tenor", 70);
    await expect(app.volumeSlider("Tenor")).toHaveAttribute("aria-valuetext", "70%");
    expect(await app.partGain("Tenor")).toBeCloseTo(0.7);
    expect(errors).toEqual([]);
});

test("each part's mixer controls are full targets that do not overlap, and the slider has its own row on phones in portrait", async ({
    page,
}, testInfo) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    for (const [i, part] of PARTS.entries()) {
        await app.part(part).scrollIntoViewIfNeeded();
        expect(await targetProblems(page, { within: `#part-${i} [data-part-mixer]` }), part).toEqual([]);
    }

    const mute = (await app.mixToggle("Soprano", "Mute").boundingBox())!;
    const volume = (await app
        .volumeSlider("Soprano")
        .locator("xpath=ancestor::*[contains(@class, 'MuiSlider-root')][1]")
        .boundingBox())!;
    if (testInfo.project.name.endsWith("phone-portrait")) {
        expect(volume.y, "the slider is below Mute and Solo").toBeGreaterThanOrEqual(mute.y + mute.height);
        await expect(app.mixToggle("Soprano", "Mute")).toHaveText("Mute");
    } else {
        // One row, icon-only toggles (phone landscape and the desktop column), with More on it too.
        expect(Math.abs(volume.y + volume.height / 2 - (mute.y + mute.height / 2))).toBeLessThan(4);
        expect(await moreOffRow(page, "Soprano")).toBeLessThan(4);
        await expect(app.mixToggle("Soprano", "Mute")).toHaveText("");
    }
});

/** How far a part's More button sits from its Mute toggle's row (px between their vertical centers). */
const moreOffRow = async (page: Page, part: string) => {
    const app = new AppPage(page);
    const mute = (await app.mixToggle(part, "Mute").boundingBox())!;
    const more = (await page.getByRole("button", { name: `More actions for ${part}`, exact: true }).boundingBox())!;
    return Math.abs(more.y + more.height / 2 - (mute.y + mute.height / 2));
};

// The desktop column is at its narrowest (380 px) from 900 to about 1270 px wide, where More used to drop onto a row of
// its own under the slider (seen on the live site at 900 and 1024 px, Dec 22). The row now keeps More on it, gives the
// slider what is left, and shows the percentage only where there is room for it.
test("the one row keeps More on it in the narrowest desktop column", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("desktop"), "the narrow desktop column is a desktop window size");
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    for (const size of [
        { width: 1440, height: 900 },
        { width: 900, height: 600 },
        { width: 1024, height: 768 },
        { width: 1280, height: 800 },
    ]) {
        await page.setViewportSize(size);
        for (const [i, part] of PARTS.entries()) {
            // The mixer spans its card (a size container has no content width of its own to fall back on).
            const [card, mixer] = await page.evaluate(
                (index) =>
                    [`#part-${index}`, `#part-${index} [data-part-mixer]`].map(
                        (selector) => document.querySelector(selector)!.getBoundingClientRect().width
                    ),
                i
            );
            expect(mixer, `${part} mixer spans its card at ${size.width} px`).toBeGreaterThanOrEqual(card - 32);
            expect(await moreOffRow(page, part), `${part} at ${size.width} px`).toBeLessThan(4);
            const slider = (await app
                .volumeSlider(part)
                .locator("xpath=ancestor::*[contains(@class, 'MuiSlider-root')][1]")
                .boundingBox())!;
            expect(slider.width, `${part} slider at ${size.width} px`).toBeGreaterThanOrEqual(48);
        }
        await app.part("Soprano").scrollIntoViewIfNeeded();
        expect(await targetProblems(page, { within: "#part-0 [data-part-mixer]" }), `at ${size.width} px`).toEqual([]);
        await page.screenshot({ path: testInfo.outputPath(`part-row-${size.width}.png`) });
    }

    // The percentage is shown where the row has room for it (the 1440 px column).
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(app.part("Soprano").locator("[data-volume-percent]")).toBeVisible();
});
