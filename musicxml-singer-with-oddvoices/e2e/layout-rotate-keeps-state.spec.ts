import { expect, test, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: app-layout, "Layout is chosen by viewport size", scenario "Rotate a phone while playing" (task 3.4): turning
// the phone switches the layout without interrupting playback or losing a lyrics draft or the part list's scroll.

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

    const draft = "Sing we now a draft not saved";
    const lyrics = await app.openLyricsEditor("Alto");
    await lyrics.fill(draft);
    await app.play();
    await expect.poll(() => app.isPlaying()).toBe(true);
    const starts = (await app.partStarts()).length;
    // Scroll the part list itself so the Alto's editor is at its top: fill() scrolls only if the editor is out of
    // view, which differs between engines (WebKit left it at 0).
    await lyrics.evaluate((editor) => {
        const main = editor.closest("main")!;
        main.scrollTop += editor.getBoundingClientRect().top - main.getBoundingClientRect().top;
    });
    const scrolledTo = await partListScroll(page);
    expect(scrolledTo, "the part list scrolled to the Alto's editor").toBeGreaterThan(0);
    expect(await layout(page)).toBe("portrait");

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
        await expect(app.part("Alto").getByRole("textbox"), `lyrics draft after turning to ${expected}`).toHaveValue(
            draft
        );
    }
    // The part list keeps its place (it scrolled to show the editor).
    expect(await partListScroll(page)).toBeCloseTo(scrolledTo, -1);
    expect(errors).toEqual([]);
});
