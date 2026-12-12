import { expect, test, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: app-layout, "Layout is chosen by viewport size", scenario "Rotate a phone while playing" (task 3.4): turning
// the phone switches the layout without interrupting playback or losing a lyrics draft (in the open lyrics dialog) or
// the part list's scroll.

const layout = (page: Page) => page.locator("[data-layout]").getAttribute("data-layout");
const partListScroll = (page: Page) => page.locator("main").evaluate((main) => main.scrollTop);

test("rotating while playing keeps playback, the lyrics draft and the place in the part list", async ({
    page,
}, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("phone-portrait"), "starts upright on a phone");
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    await app.play();
    await expect.poll(() => app.isPlaying()).toBe(true);
    // Scroll the part list itself so the Alto is at its top.
    await app.part("Alto").evaluate((part) => {
        const main = part.closest("main")!;
        main.scrollTop += part.getBoundingClientRect().top - main.getBoundingClientRect().top;
    });
    const scrolledTo = await partListScroll(page);
    expect(scrolledTo, "the part list scrolled to the Alto").toBeGreaterThan(0);
    expect(await layout(page)).toBe("portrait");

    // A draft in the Alto's lyrics dialog (full screen in portrait), not saved.
    const draft = "Sing we now a draft not saved";
    const lyrics = await app.openLyricsEditor("Alto");
    await lyrics.fill(draft);
    const starts = (await app.partStarts()).length;

    for (const [size, expected] of [
        [{ width: 844, height: 390 }, "landscape"],
        [{ width: 390, height: 844 }, "portrait"],
    ] as const) {
        const before = await app.position();
        await page.setViewportSize(size);
        await expect.poll(() => layout(page)).toBe(expected);
        // Still playing from where it was: the position moves on and no part was started again.
        await expect.poll(() => app.position()).toBeGreaterThan(before);
        expect(await app.isPlaying(), `playing after turning to ${expected}`).toBe(true);
        expect((await app.partStarts()).length, `no part restarted after turning to ${expected}`).toBe(starts);
        await expect(lyrics, `lyrics draft after turning to ${expected}`).toHaveValue(draft);
    }
    // Closing the dialog finds the part list where it was.
    await app.lyricsDialog("Alto").getByRole("button", { name: "Cancel" }).click();
    await expect(app.lyricsDialog("Alto")).toBeHidden();
    expect(await partListScroll(page)).toBeCloseTo(scrolledTo, -1);
    expect(errors).toEqual([]);
});
