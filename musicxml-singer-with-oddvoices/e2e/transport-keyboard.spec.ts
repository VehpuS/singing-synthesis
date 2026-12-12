import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: playback-transport, "Keyboard operation": Space and the arrow keys drive the transport from the page, but not
// while typing lyrics; every control is reachable with Tab.

test("Space plays and pauses, arrows seek, and typing lyrics is left alone", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    await page.locator("body").click({ position: { x: 1, y: 1 } }); // focus on the page, not a control
    await page.keyboard.press("Space");
    await expect.poll(() => app.isPlaying()).toBe(true);
    await page.keyboard.press("Space");
    await expect.poll(() => app.isPlaying()).toBe(false);

    const before = await app.position();
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => app.position()).toBeCloseTo(Math.min(before + 5, await app.duration()), 1);

    // In the lyrics editor Space types a space and the transport does not move.
    const lyrics = await app.openLyricsEditor("Soprano");
    await lyrics.click();
    await page.keyboard.press("End");
    const text = await lyrics.inputValue();
    await page.keyboard.press("Space");
    await expect(lyrics).toHaveValue(`${text} `);
    expect(await app.isPlaying()).toBe(false);
    expect(errors).toEqual([]);
});

test("the position slider's arrow keys move 5 s from the exact position while playing (responsive F.6)", async ({
    page,
}) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    await app.play();
    await expect.poll(() => app.isPlaying()).toBe(true);

    const slider = page.getByRole("slider", { name: "Position" });
    await slider.focus();
    const before = await app.position();
    await slider.press("ArrowRight");
    // From the exact position, so not snapped to a whole second (playback moves on meanwhile; allow for it).
    const after = await app.position();
    expect(after - before).toBeGreaterThanOrEqual(5);
    expect(after - before).toBeLessThan(5.5);
    expect(await app.isPlaying()).toBe(true);
});

test("every transport control can be reached with Tab and has a name", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    const reached = new Set<string>();
    const wanted = ["Back 5 seconds", "Play", "Forward 5 seconds", "Stop", "Position"];
    // The transport is docked below the part list and comes after it in focus order, as it does on screen
    // (responsive-layout-and-design-tokens 3.2), so Tab passes every part's controls first.
    for (let i = 0; i < 300 && reached.size < wanted.length; i++) {
        await page.keyboard.press("Tab");
        const name = await page.evaluate(() => {
            const element = document.activeElement as HTMLElement | null;
            return element?.getAttribute("aria-label") ?? element?.closest("[aria-label]")?.getAttribute("aria-label");
        });
        if (name && wanted.includes(name)) reached.add(name);
    }
    expect([...reached].sort()).toEqual([...wanted].sort());
});
