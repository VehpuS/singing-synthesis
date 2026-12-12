import { expect, test, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { MIN_TARGET } from "./helpers/targets";
import { AppPage } from "./pages/app";

// Spec: ui-accessibility (accessible-part-mixer-controls 2.3).
// - "Headings outline the page": one level-1 heading for the app, a level-2 heading per part and per section, no
//   skipped levels.
// - "Skip to parts": the first Tab on a page with a score focuses a visible "Skip to parts" link, and activating it
//   moves focus to the first part. "Skip to playback" follows it (responsive-layout-and-design-tokens F.4: without
//   it the docked transport comes after every part's controls).

const PARTS = ["Soprano", "Alto", "Tenor", "Bass"];

/** Every heading exposed to assistive technology, in document order. */
const headingOutline = (page: Page) =>
    page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6, [role=heading]"))
            // Rendered and not hidden (a closed accordion's content is visibility: hidden); visually hidden titles stay.
            .filter((h) => h.getClientRects().length > 0 && getComputedStyle(h).visibility !== "hidden")
            .map((h) => ({
                level: Number(h.getAttribute("aria-level") ?? h.tagName.slice(1)),
                text: (h.textContent ?? "").trim(),
            }))
    );

/** Start keyboard navigation from the top of the page, as after loading it. */
const focusPageStart = (page: Page) =>
    page.evaluate(() => {
        (document.activeElement as HTMLElement | null)?.blur();
        window.getSelection()?.removeAllRanges();
    });

const loadScore = async (page: Page) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.expectPartNames(PARTS);
    return app;
};

test("the headings outline the page: the app title, then one level-2 heading per part and section", async ({
    page,
}) => {
    await loadScore(page);
    const outline = await headingOutline(page);

    expect(outline.filter((h) => h.level === 1)).toHaveLength(1);
    expect(outline[0].level).toBe(1);
    // The parts come straight after the title, as level-2 headings.
    expect(outline.slice(1, 1 + PARTS.length)).toEqual(PARTS.map((text) => ({ level: 2, text })));
    // No level is skipped on the way down.
    outline.forEach((heading, i) => {
        if (i > 0)
            expect(heading.level, `"${heading.text}" after "${outline[i - 1].text}"`).toBeLessThanOrEqual(
                outline[i - 1].level + 1
            );
    });
});

test("the first Tab focuses a visible Skip to parts link, which moves focus to the first part", async ({ page }) => {
    await loadScore(page);
    await focusPageStart(page);

    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to parts" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    const box = await skip.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(MIN_TARGET);
    expect(box?.y).toBeGreaterThanOrEqual(0);

    await page.keyboard.press("Enter");
    await expect(page.getByRole("region", { name: "Soprano", exact: true })).toBeFocused();
    // The link hides again once it loses focus.
    expect((await skip.boundingBox())?.height ?? 0).toBeLessThanOrEqual(1);

    // Tab carries on from the first part, not from the top bar.
    await page.keyboard.press("Tab");
    const inSoprano = await page.evaluate(() => !!document.activeElement?.closest("#part-0"));
    expect(inSoprano).toBe(true);
});

test("Skip to playback moves focus to the docked transport", async ({ page }) => {
    const app = await loadScore(page);
    await app.waitAllReady();
    await focusPageStart(page);

    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to playback" })).toBeFocused();
    await page.keyboard.press("Enter");
    const playback = page.getByRole("group", { name: "Playback" });
    expect(await playback.evaluate((group) => group.contains(document.activeElement))).toBe(true);
    await expect(page.locator(":focus")).toBeVisible();
});
