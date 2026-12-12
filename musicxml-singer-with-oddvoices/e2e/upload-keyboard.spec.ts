import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: ui-accessibility, "Everything is reachable and operable by keyboard", scenario "Upload by keyboard"
// (accessible-part-mixer-controls 2.2): Tab reaches the upload control on a fresh page, and Enter opens the file
// chooser; the chosen score loads as with the mouse.

/** The focused element's accessible name, roughly: its label or its text. */
const focusedName = (page: import("@playwright/test").Page) =>
    page.evaluate(() => {
        const element = document.activeElement;
        return element ? (element.getAttribute("aria-label") ?? element.textContent ?? "").trim() : "";
    });

test("Tab reaches Upload on a fresh page, Enter opens the file chooser, and the score loads", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    // Listen before any key press: Playwright starts intercepting the chooser only once a listener exists, and that
    // takes a moment, so a listener added just before Enter can miss it.
    const chooser = page.waitForEvent("filechooser", { timeout: 20_000 });

    let presses = 0;
    while (!/^Upload/.test(await focusedName(page))) {
        expect(++presses, "Tab presses to reach an upload control").toBeLessThan(20);
        await page.keyboard.press("Tab");
    }
    await expect(page.locator(":focus")).toBeVisible();

    await page.keyboard.press("Enter");
    await (await chooser).setFiles(FIXTURES.satbShort);
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
});
