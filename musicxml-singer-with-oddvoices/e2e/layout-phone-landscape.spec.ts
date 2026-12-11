import { expect, test, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: app-layout, "Phone landscape layout" (task 3.5): the top bar and the transport bar are each one row of at
// most 56 px, at least 270 px stay for the part list (score closed), and the part list scrolls on its own.

/** Heights of the shell's rows, and where the bars are, before and after scrolling the part list. */
const shell = (page: Page) =>
    page.evaluate(() => {
        const box = (element: Element | null) => element!.getBoundingClientRect();
        const header = document.querySelector("header");
        const main = document.querySelector("main")!;
        const transport = document.querySelector('[role="group"][aria-label="Playback"]');
        const play = transport!.querySelector('[aria-label="Play"], [aria-label="Pause"]');
        return {
            header: Math.round(box(header).height),
            transport: Math.round(box(transport).height),
            // One row: the slider sits level with Play.
            transportRows: Math.abs(box(play).top - box(transport!.querySelector(".MuiSlider-root")).top) < 30 ? 1 : 2,
            partList: Math.round(main.clientHeight),
            partListScrolls: main.scrollHeight > main.clientHeight,
            headerTop: Math.round(box(header).top),
            transportTop: Math.round(box(transport).top),
        };
    });

for (const size of [
    { width: 844, height: 390 },
    { width: 667, height: 375 },
]) {
    test(`phone landscape at ${size.width} × ${size.height}: slim bars, room for the parts, parts scroll on their own`, async ({
        page,
    }, testInfo) => {
        test.skip(!testInfo.project.name.endsWith("phone-landscape"), "phone landscape only");
        await page.setViewportSize(size);
        const app = new AppPage(page);
        await app.open();
        await app.upload(FIXTURES.sixParts);
        await app.waitAllReady();
        await expect(page.locator("[data-layout]")).toHaveAttribute("data-layout", "landscape");
        await expect(page.getByRole("banner").getByRole("button", { name: "Score", exact: true })).toHaveAttribute(
            "aria-pressed",
            "false"
        );

        const before = await shell(page);
        expect(before.header, "top bar height").toBeLessThanOrEqual(56);
        expect(before.transport, "transport bar height").toBeLessThanOrEqual(56);
        expect(before.transportRows, "transport rows").toBe(1);
        expect(before.partList, "height left for the part list").toBeGreaterThanOrEqual(270);
        expect(before.partListScrolls, "six parts overflow the part list").toBe(true);

        await app.scrollToEnd();
        const after = await shell(page);
        expect([after.headerTop, after.transportTop], "the bars stay put while the parts scroll").toEqual([
            before.headerTop,
            before.transportTop,
        ]);
    });
}
