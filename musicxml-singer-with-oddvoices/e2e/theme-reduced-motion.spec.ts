import { expect, test, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: visual-theme, "Motion respects reduced-motion" (task 6.2): with the system set to reduce motion, the score
// pane, dialogs, menus and expanding sections appear at once instead of fading, sliding or growing.

/** Elements that are animating or have a CSS transition, as "tag.class (duration)" lines. */
const moving = (page: Page) =>
    page.evaluate(() => {
        const animated = document.getAnimations().map((animation) => {
            const target = (animation.effect as KeyframeEffect | null)?.target;
            return `animation on ${target?.tagName.toLowerCase() ?? "?"}`;
        });
        const transitioned = [...document.querySelectorAll<HTMLElement>("body *")]
            .filter((element) => {
                const durations = getComputedStyle(element).transitionDuration.split(",");
                return durations.some((duration) => parseFloat(duration) > 0);
            })
            .map((element) => `${element.tagName.toLowerCase()}.${element.className.toString().split(" ")[0]}`);
        return [...animated, ...transitioned];
    });

/** Opens the score, then About (desktop: a dialog from the More menu; phones: an expanding section), noting what moves. */
const openThings = async (page: Page, app: AppPage) => {
    const seen: string[] = [];
    if ((await app.scoreToggle().getAttribute("aria-pressed")) !== "true") {
        await app.openScore();
        seen.push(...(await moving(page)));
        // In phone portrait the score covers the parts; close it to reach About.
        if (await page.getByRole("dialog", { name: "Score" }).isVisible()) {
            await page.getByRole("button", { name: "Close score" }).click();
        }
    }
    await app.openAbout();
    seen.push(...(await moving(page)));
    return seen;
};

test("with reduced motion, the score pane, menus, dialogs and sections appear without animation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    expect(await openThings(page, app)).toEqual([]);
});

test("without reduced motion, the same steps animate (so the check above can fail)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    expect(await openThings(page, app)).not.toEqual([]);
});
