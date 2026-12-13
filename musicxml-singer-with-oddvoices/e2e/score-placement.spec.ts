import { expect, test, type Locator, type Page } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: app-layout, phone landscape "Score beside the parts", desktop "Score and mixer together", and "Score viewer
// fits and stays stable" (task 4.2). Placement per design Decision 2: a dialog over everything but the transport in
// phone portrait, a side pane with Expand in phone landscape, the main column beside the parts on desktop.

const project = (name: string) => name.replace(/^(chromium|webkit)-/, "");
const box = async (locator: Locator) => (await locator.boundingBox())!;
const transport = (page: Page) => page.getByRole("group", { name: "Playback" });

test("phone portrait: the score covers all but the transport, which still plays; Close and Escape go back", async ({
    page,
}, testInfo) => {
    test.skip(project(testInfo.project.name) !== "phone-portrait", "phone portrait only");
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    await expect(app.scorePane()).toHaveCount(0);

    await app.openScore();
    const pane = page.getByRole("dialog", { name: "Score" });
    await expect(pane).toBeVisible();
    await expect(pane.getByRole("button", { name: "Close score" })).toBeFocused();
    const paneBox = await box(pane);
    const transportBox = await box(transport(page));
    expect(paneBox.y, "covers the top bar").toBe(0);
    expect(paneBox.y + paneBox.height, "ends at the transport").toBeCloseTo(transportBox.y, 0);
    // The transport stays usable under an open score.
    await app.play();
    await expect.poll(() => app.isPlaying()).toBe(true);
    await app.pause();

    await pane.getByRole("button", { name: "Close score" }).click();
    await expect(app.scorePane()).toHaveCount(0);
    await expect(app.scoreToggle()).toBeFocused();
    await expect(app.scoreToggle()).toHaveAttribute("aria-pressed", "false");

    await app.openScore();
    await page.keyboard.press("Escape");
    await expect(app.scorePane()).toHaveCount(0);
    expect(errors).toEqual([]);
});

test("phone landscape: the score is a side pane that scrolls on its own and expands to the full width", async ({
    page,
}, testInfo) => {
    test.skip(project(testInfo.project.name) !== "phone-landscape", "phone landscape only");
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.sixParts);
    await app.waitAllReady();
    await app.openScore();

    const pane = page.getByRole("region", { name: "Score" });
    const parts = page.getByRole("main");
    const [paneBox, partsBox] = [await box(pane), await box(parts)];
    expect(partsBox.x + partsBox.width, "part list on the left, score on the right").toBeLessThanOrEqual(paneBox.x + 1);
    expect(paneBox.width / page.viewportSize()!.width, "score takes about 55%").toBeCloseTo(0.55, 1);

    // Each scrolls on its own.
    const scrollTops = () =>
        page.evaluate(() => [
            document.querySelector("main")!.scrollTop,
            document.querySelector("[data-score-scroll]")!.scrollTop,
        ]);
    await page.evaluate(() => (document.querySelector("[data-score-scroll]")!.scrollTop = 200));
    expect(await scrollTops()).toEqual([0, 200]);
    await app.scrollToEnd();
    expect((await scrollTops())[1], "scrolling the parts leaves the score").toBe(200);

    const expand = pane.getByRole("button", { name: "Expand score" });
    await expand.click();
    await expect(expand).toHaveAttribute("aria-pressed", "true");
    await expect(parts).toBeHidden();
    expect((await box(pane)).width).toBeCloseTo(page.viewportSize()!.width, -1);
    await expand.click();
    await expect(parts).toBeVisible();

    await pane.getByRole("button", { name: "Close score" }).click();
    await expect(app.scorePane()).toHaveCount(0);
    await expect(app.scoreToggle()).toBeFocused();
});

test("desktop: the score is shown beside the part list, both at once, without scrolling the page", async ({
    page,
}, testInfo) => {
    test.skip(project(testInfo.project.name) !== "desktop", "desktop only");
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    // Shown by default once a score is loaded.
    const pane = page.getByRole("region", { name: "Score" });
    await expect(pane).toBeVisible();
    await expect(app.scoreToggle()).toHaveAttribute("aria-pressed", "true");
    await app.openScore();
    const [paneBox, partsBox] = [await box(pane), await box(page.getByRole("main"))];
    expect(paneBox.x + paneBox.width, "score on the left, part list on the right").toBeLessThanOrEqual(partsBox.x + 1);
    expect(partsBox.width, "part list column 380–440 px").toBeGreaterThanOrEqual(380);
    expect(partsBox.width).toBeLessThanOrEqual(440);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), "page scrolls").toBe(true);
    // Every part is in the part list column, and all four compact cards are in view at once, without scrolling the
    // column (responsive-layout-and-design-tokens F.5, done by accessible-part-mixer-controls).
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    for (const part of ["Soprano", "Alto", "Tenor", "Bass"]) {
        const card = await box(app.part(part));
        expect(card.y, `${part} card starts in the column`).toBeGreaterThanOrEqual(partsBox.y - 1);
        expect(card.y + card.height, `${part} card ends in the column`).toBeLessThanOrEqual(
            partsBox.y + partsBox.height + 1
        );
    }
    expect(await page.getByRole("main").evaluate((main) => main.scrollTop), "the column is not scrolled").toBe(0);

    // The toggle hides and shows it.
    await app.scoreToggle().click();
    await expect(app.scorePane()).toHaveCount(0);
    await app.openScore();
    await expect(pane).toBeVisible();
});

test("content is no wider than 1440 px on a wide desktop screen", async ({ page }, testInfo) => {
    test.skip(project(testInfo.project.name) !== "desktop", "desktop only");
    await page.setViewportSize({ width: 1920, height: 1080 });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.openScore();
    const [paneBox, partsBox] = [await box(app.scorePane()), await box(page.getByRole("main"))];
    expect(partsBox.x + partsBox.width - paneBox.x).toBeCloseTo(1440, 0);
    expect(paneBox.x, "centered").toBeCloseTo((1920 - 1440) / 2, 0);
});

test("playback does not re-render the score", async ({ page }, testInfo) => {
    test.skip(project(testInfo.project.name) !== "desktop", "desktop only");
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    await app.openScore();
    await app.markScoreDrawing();

    await app.play();
    await expect.poll(() => app.position()).toBeGreaterThan(1.5);
    await app.pause();
    expect(await app.isSameScoreDrawing(), "the score was not laid out again during playback").toBe(true);
});

test("turning the phone with the score open keeps the same score and re-flows it to the new width", async ({
    page,
}, testInfo) => {
    test.skip(project(testInfo.project.name) !== "phone-portrait", "starts upright on a phone");
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    await app.openScore();
    // Marks the pane's element: a remount (which would load the score again) would lose the mark.
    await app.scorePane().evaluate((pane) => pane.setAttribute("data-e2e-pane", "1"));
    const drawingWidth = () =>
        page.evaluate(() => document.querySelector('svg[id^="osmdSvgPage"]')!.getBoundingClientRect().width);
    const before = await drawingWidth();

    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.getByRole("region", { name: "Score" })).toBeVisible();
    await expect(app.scorePane()).toHaveAttribute("data-e2e-pane", "1");
    const paneWidth = (await box(app.scorePane())).width;
    await expect.poll(drawingWidth, { message: "the score re-flows to the side pane" }).not.toBeCloseTo(before, 0);
    // WebKit can draw the score once at the full new width before the pane settles, so wait for it to fit.
    await expect.poll(drawingWidth, { message: "the score fits the side pane" }).toBeLessThanOrEqual(paneWidth);
});

test("the score pane's header stays one row on small phones, keeping the pane's name", async ({ page }, testInfo) => {
    test.skip(!project(testInfo.project.name).startsWith("phone"), "phones only");
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    // iPhone SE in each orientation, then a larger phone. Whether "Score" fits at 320 px depends on the font, so it is
    // only checked where the answer does not: hidden in the 310 px side pane at 568 × 320, shown again at 734 × 343.
    for (const [width, height, titleShown] of [
        [320, 568, undefined],
        [568, 320, false],
        [734, 343, true],
    ] as const) {
        await page.setViewportSize({ width, height });
        if ((await app.scoreToggle().getAttribute("aria-pressed")) !== "true") await app.openScore();
        const title = page.locator("#score-pane-title");
        const header = title.locator("xpath=..");
        const at = `at ${width} × ${height}`;
        // One row, as tall as its 44 px controls plus padding, and nothing sticking out of it.
        await expect.poll(async () => (await box(header)).height, { message: `header height ${at}` }).toBeLessThan(60);
        expect(await header.evaluate((row) => row.scrollWidth - row.clientWidth), `header overflow ${at}`).toBe(0);
        if (titleShown !== undefined) {
            await expect
                .poll(async () => (await box(title)).width > 1, { message: `title shown ${at}` })
                .toBe(titleShown);
        }
        await expect(app.scorePane(), `pane still named Score ${at}`).toHaveAccessibleName("Score");
    }
});
