import { expect, test, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: app-layout, "The top bar shows the whole name" (open-musescore-files, task 5.2). In phone portrait the status
// is on its own line under the name, in a bar as tall as before.

/** Widths to check in each project, keeping the project's height so each stays in its own layout. */
const WIDTHS: Record<string, number[]> = {
    "phone-portrait": [320, 360, 390],
    "phone-landscape": [568, 844],
    desktop: [900, 1440],
};

/** Where the name and the status are, and whether the name is cut. */
const measure = (page: Page) =>
    page.evaluate(() => {
        const name = document.querySelector<HTMLElement>("header h1")!;
        const status = document.querySelector<HTMLElement>("header [role=status]")!;
        const bar = name.parentElement!;
        const nameBox = name.getBoundingClientRect();
        const statusBox = status.getBoundingClientRect();
        return {
            text: name.textContent,
            nameCut: name.scrollWidth > name.clientWidth + 1 || nameBox.bottom > bar.getBoundingClientRect().bottom + 1,
            statusUnderName: statusBox.top >= nameBox.bottom - 1,
            statusInBar: statusBox.bottom <= bar.getBoundingClientRect().bottom + 1,
            barHeight: Math.round(bar.getBoundingClientRect().height),
            sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
    });

test("the top bar shows the app's whole name at every width", async ({ page }, testInfo) => {
    const layout = testInfo.project.name.replace(/^(chromium|webkit)-/, "");
    const widths = WIDTHS[layout];
    test.skip(!widths, `no widths for ${layout}`);
    const portrait = layout === "phone-portrait";
    const height = page.viewportSize()!.height;
    const app = new AppPage(page);
    await app.open();

    const check = async (state: string) => {
        for (const width of widths) {
            await page.setViewportSize({ width, height });
            await expect
                .poll(() => measure(page), { message: `${state}, at ${width} × ${height}` })
                .toEqual({
                    text: "Score Singer",
                    nameCut: false,
                    statusUnderName: portrait,
                    statusInBar: true,
                    barHeight: { "phone-portrait": 56, "phone-landscape": 48, desktop: 64 }[layout],
                    sideways: 0,
                });
        }
    };
    await check("with no score");
    await app.upload(FIXTURES.sixParts);
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass", "Soprano 2", "Bass 2"]);
    await check("with a score");
});

test("with text at 200% the phone's top bar grows instead of cutting the name", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("phone-portrait"), "the two-line bar is phone portrait's");
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.sixParts);
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass", "Soprano 2", "Bass 2"]);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await expect
        .poll(() => measure(page))
        .toMatchObject({ nameCut: false, statusUnderName: true, statusInBar: true, sideways: 0 });
    expect((await measure(page)).barHeight).toBeGreaterThan(56);
});
