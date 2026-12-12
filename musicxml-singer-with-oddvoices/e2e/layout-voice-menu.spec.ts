import { expect, test, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: sinsy-wasm-engine, "Sinsy described in the menu" (task 5.1): the Voice menu groups the oddvoices voices and the
// Sinsy voice under "oddvoices" and "Sinsy", says how many languages the Sinsy voice sings (sinsy-languages 5.3) and
// that it is robotic, and, open, fits each reference layout with 44 px rows. A picture of the open menu is kept in each
// project's output for review.

/** Where the open menu sits, and what in it would be cut off or too small to tap. */
const menuBox = (page: Page) =>
    page.evaluate(() => {
        const listbox = document.querySelector('[role="listbox"]')!;
        const paper = listbox.closest(".MuiPaper-root")!;
        const box = paper.getBoundingClientRect();
        const options = [...listbox.querySelectorAll('[role="option"]')];
        return {
            insideViewport:
                box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight,
            scrollsSideways: paper.scrollWidth > paper.clientWidth,
            optionsUnder44: options
                .filter((option) => option.getBoundingClientRect().height < 44)
                .map((option) => option.getAttribute("data-value")),
        };
    });

test("the Voice menu groups its voices by engine and fits the layout", async ({ page }, testInfo) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    await app.part("Bass").getByRole("combobox", { name: "Voice for Bass" }).click();
    const listbox = page.getByRole("listbox");
    await expect(listbox).toBeVisible();
    // Wait for the menu's fade-in to end, so the picture shows it as it is read.
    await page.waitForFunction(() =>
        document.getAnimations().every((animation) => {
            const target = (animation.effect as KeyframeEffect | null)?.target;
            return animation.playState !== "running" || !target?.closest(".MuiModal-root");
        })
    );

    await expect(listbox.getByRole("group")).toHaveText(["oddvoices", "Sinsy"]);
    await expect(listbox.getByRole("option")).toHaveText(["air", "cicada", "quake", /^sinsy/]);
    const sinsy = listbox.getByRole("option", { name: /^sinsy/ });
    await expect(sinsy).toContainText(/\d+ languages/);
    await expect(sinsy).toContainText("robotic");
    await expect(sinsy).toBeInViewport();
    expect(await menuBox(page)).toEqual({ insideViewport: true, scrollsSideways: false, optionsUnder44: [] });

    await page.screenshot({ path: testInfo.outputPath(`voice-menu-${testInfo.project.name}.png`) });

    // The group labels are not choices: the arrow keys go from quake straight to sinsy.
    await listbox.getByRole("option", { name: "quake", exact: true }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(sinsy).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(listbox).toBeHidden();
    expect(await app.voice("Bass")).toBe("air");
});
