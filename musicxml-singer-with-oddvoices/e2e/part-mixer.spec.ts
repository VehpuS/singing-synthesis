import { expect, test } from "@playwright/test";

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
        // One row, icon-only toggles (phone landscape and the desktop column).
        expect(Math.abs(volume.y + volume.height / 2 - (mute.y + mute.height / 2))).toBeLessThan(4);
        await expect(app.mixToggle("Soprano", "Mute")).toHaveText("");
    }
});
