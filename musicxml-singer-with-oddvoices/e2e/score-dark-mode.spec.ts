import { expect, test } from "@playwright/test";

import { contrastRatio } from "../src/theme/contrast";
import { colors, scoreColors } from "../src/theme/tokens";
import { ALL_SCORES, FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: visual-theme, "The score follows the color scheme by default" (task 4.3) and "The user can choose the score's
// appearance" (task 4.4). OSMD draws in black; the score
// surface maps that black to the page's ink colour, so every score in the fixtures must stay readable on a dark page.

const toHex = (cssColor: string) => {
    const match = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(cssColor);
    if (!match) throw new Error(`Not an rgb() colour: ${cssColor}`);
    return (
        "#" +
        match
            .slice(1, 4)
            .map((channel) => Number(channel).toString(16).padStart(2, "0"))
            .join("")
    );
};

for (const [name, path] of Object.entries(ALL_SCORES)) {
    test(`${name}: every part of the score is readable on a dark page`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: "dark" });
        const app = new AppPage(page);
        await app.open();
        await app.upload(path);
        await app.openScore();

        const { appearance, page: pageColour, paints } = await app.scoreColors();
        expect(appearance).toBe("dark");
        expect(toHex(pageColour)).toBe(scoreColors.dark.scorePage);
        expect(paints.length, "colours drawn").toBeGreaterThan(0);
        const unreadable = paints.filter((paint) => contrastRatio(toHex(paint), toHex(pageColour)) < 4.5);
        expect(unreadable, "colours below 4.5:1 against the page").toEqual([]);
    });
}

test("the score is black on a white page in light mode", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.openScore();

    const { appearance, page: pageColour, paints } = await app.scoreColors();
    expect(appearance).toBe("light");
    expect(pageColour).toBe("rgb(255, 255, 255)");
    expect(paints).toEqual(["rgb(0, 0, 0)"]);
});

test("the score follows a scheme change at once, without loading or laying it out again", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.openScore();
    await app.markScoreDrawing();

    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(async () => (await app.scoreColors()).appearance).toBe("dark");
    expect(toHex((await app.scoreColors()).page)).toBe(scoreColors.dark.scorePage);
    expect(await app.isSameScoreDrawing(), "the same SVG: no reload or re-layout").toBe(true);
});

test("Light page in a dark app: the score turns black on white at once, the app stays dark, the place is kept", async ({
    page,
}) => {
    await page.emulateMedia({ colorScheme: "dark" });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.openScore();
    await app.markScoreDrawing();
    const scroll = page.locator("[data-score-scroll]");
    await scroll.evaluate((region) => (region.scrollTop = 120));
    const scrolledTo = await scroll.evaluate((region) => region.scrollTop);

    await app.chooseScoreAppearance("Light page");
    const { appearance, page: pageColour, paints } = await app.scoreColors();
    expect(appearance).toBe("light");
    expect(pageColour).toBe("rgb(255, 255, 255)");
    expect(paints).toEqual(["rgb(0, 0, 0)"]);
    expect(toHex((await app.frame()).bodyBackground), "the rest of the app stays dark").toBe(colors.dark.bg);
    expect(await scroll.evaluate((region) => region.scrollTop), "the score keeps its place").toBe(scrolledTo);
    expect(await app.isSameScoreDrawing(), "the same SVG: no reload or re-layout").toBe(true);
});

test("the score appearance chosen is remembered across visits", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.openScore();
    await app.chooseScoreAppearance("Dark page");

    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.openScore();
    expect((await app.scoreColors()).appearance, "a dark page in the light scheme").toBe("dark");
    await expect(app.scorePane().getByRole("button", { name: "Dark page" })).toHaveAttribute("aria-pressed", "true");
});
