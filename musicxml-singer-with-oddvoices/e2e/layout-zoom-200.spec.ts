import { expect, test, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: visual-theme, "Text scales with user settings", scenario "200% zoom" (task 6.2): a 1440 × 900 window at 200%
// zoom lays out like a 720 × 450 one with twice the pixels. Every control stays visible and operable and no text is
// clipped. (720 × 450 is short and wide, so the app uses its phone landscape layout.)

test.use({ viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 });

/** Problems on the page: sideways overflow, controls off-screen or covered, text cut off. */
const problems = (page: Page) =>
    page.evaluate(() => {
        const found: string[] = [];
        const width = document.documentElement.clientWidth;
        const height = document.documentElement.clientHeight;
        if (document.documentElement.scrollWidth > width) found.push("the page scrolls sideways");
        const describe = (element: Element) =>
            element.getAttribute("aria-label") ?? (element.textContent ?? "").trim().slice(0, 30) ?? element.tagName;
        const scrolls = (element: Element) => {
            for (let parent = element.parentElement; parent; parent = parent.parentElement) {
                const { overflowY } = getComputedStyle(parent);
                if ((overflowY === "auto" || overflowY === "scroll") && parent.scrollHeight > parent.clientHeight)
                    return parent;
            }
            return null;
        };
        // Shown to screen readers only (1 px, clipped): a skip link until it is focused, a title that does not fit.
        const visuallyHidden = (element: Element) => {
            for (let node: Element | null = element; node; node = node.parentElement) {
                if (getComputedStyle(node).clipPath === "inset(50%)" && node.getBoundingClientRect().width <= 1)
                    return true;
            }
            return false;
        };
        const controls = document.querySelectorAll<HTMLElement>(
            "button, [role=button], [role=combobox], [role=slider], input[type=range], a[href], [role=menuitem]"
        );
        for (const control of controls) {
            const box = control.getBoundingClientRect();
            if (box.width === 0 && box.height === 0) continue; // hidden (e.g. a closed section's contents)
            if (control.closest("[aria-hidden=true]") || visuallyHidden(control)) continue;
            if (box.left < -0.5 || box.right > width + 0.5) {
                found.push(`${describe(control)}: off-screen sideways`);
                continue;
            }
            const region = scrolls(control);
            // Outside every scrolling region, a control must be on screen and on top (the bars).
            if (!region) {
                if (box.top < -0.5 || box.bottom > height + 0.5) found.push(`${describe(control)}: off-screen`);
                else {
                    const x = box.left + box.width / 2;
                    const y = box.top + box.height / 2;
                    const top = document.elementFromPoint(x, y);
                    if (top && !control.contains(top) && !top.contains(control))
                        found.push(`${describe(control)}: covered by ${describe(top)}`);
                }
            }
        }
        // Text cut off by a box that hides its overflow (ellipsis or clip).
        for (const element of document.querySelectorAll<HTMLElement>("body *")) {
            const style = getComputedStyle(element);
            if (style.overflowX !== "hidden" && style.overflowX !== "clip" && style.textOverflow !== "ellipsis")
                continue;
            const hasText = [...element.childNodes].some(
                (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim()
            );
            if (hasText && element.scrollWidth > element.clientWidth + 1 && !visuallyHidden(element))
                found.push(`${describe(element)}: text cut off`);
        }
        return found;
    });

test("at 200% zoom every control is reachable and works, and no text is cut off", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("desktop"), "zoom is a desktop browser setting");
    const app = new AppPage(page);
    await app.open();
    expect(await problems(page), "empty state").toEqual([]);

    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    expect(await problems(page), "parts ready").toEqual([]);

    // Operable: play and pause from the transport, open and expand the score, reach About.
    await app.play();
    await expect.poll(() => app.isPlaying()).toBe(true);
    await app.pause();
    await app.openScore();
    await expect(app.scorePane()).toBeVisible();
    expect(await problems(page), "score open").toEqual([]);
    await page.getByRole("button", { name: "Expand score" }).click();
    expect(await problems(page), "score expanded").toEqual([]);
    await page.getByRole("button", { name: "Close score" }).click();
    await app.openAbout();
    expect(await problems(page), "About open").toEqual([]);
});
