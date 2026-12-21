import { expect, test, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: app-layout, "The page fills the viewport without horizontal scrolling" (task 3.2): no horizontal scrolling at
// any width from 320 px up, with a 6-part score and the Help guide (and its phoneme table) open (user-guide 1.3 moved the table there
// from About).

/** Widths to sweep in each project, keeping the project's height so each stays in its own layout. */
const SWEEP: Record<string, number[]> = {
    "phone-portrait": [320, 360, 390, 430, 600, 820],
    "phone-landscape": [568, 667, 844, 932],
    desktop: [900, 1024, 1280, 1440],
};

/** What sticks out to the right: the page's and the content region's scroll width, and the widest offenders. */
const overflow = (page: Page) =>
    page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        const main = document.querySelector("main");
        const offenders = [...document.querySelectorAll<HTMLElement>("body *")]
            .filter((element) => {
                const box = element.getBoundingClientRect();
                return box.width > 0 && box.right > width + 0.5;
            })
            // Only the outermost offender of each subtree.
            .filter((element, _, all) => !all.some((other) => other !== element && other.contains(element)))
            .slice(0, 5)
            .map((element) => {
                const label = element.id ? `#${element.id}` : (element.className.toString().split(" ")[0] ?? "");
                return `${element.tagName.toLowerCase()}${label ? ` ${label}` : ""} → ${Math.round(element.getBoundingClientRect().right)}`;
            });
        return {
            page: document.documentElement.scrollWidth - width,
            content: main ? main.scrollWidth - main.clientWidth : 0,
            offenders,
        };
    });

test("nothing scrolls sideways from 320 px up, with six parts and Help open", async ({ page }, testInfo) => {
    const viewport = testInfo.project.name.replace(/^(chromium|webkit)-/, "");
    const widths = SWEEP[viewport];
    test.skip(!widths, `no sweep for ${viewport}`);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.sixParts);
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass", "Soprano 2", "Bass 2"]);
    await page.getByRole("button", { name: "Help", exact: true }).click();
    await page.getByRole("dialog", { name: "Help" }).getByRole("button", { name: "Phoneme Guide" }).click();
    await expect(page.locator("#phoneme-guide")).toBeVisible();

    const height = page.viewportSize()!.height;
    for (const width of widths) {
        await page.setViewportSize({ width, height });
        await expect
            .poll(() => overflow(page), { message: `at ${width} × ${height}` })
            .toEqual({
                page: 0,
                content: 0,
                offenders: [],
            });
    }
});
