import { readFileSync } from "node:fs";

import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { SINSY_CALLS } from "../src/sinsy/fakeSinsyClient";
import { FIXTURES } from "./fixtures/index";
import { axeViolations } from "./helpers/axe";
import { collectPageErrors } from "./helpers/page-errors";
import { MIN_TARGET, targetProblems } from "./helpers/targets";
import { AppPage } from "./pages/app";

// Spec: lyrics-languages (openspec/changes/align-lyrics-languages, tasks 2.1 to 2.5, fast lane). A line above the parts
// says which language the lyrics are sung in, whatever the voices are, and opens "Lyrics languages": the song's
// language, and changes for bars or words. Done sings again only the parts whose words are sung another way, and
// downloads the languages they need.

/** Every eSpeak NG dictionary downloaded so far, by name (`es_dict`); the dev server's `?url` scripts are left out. */
const watchDictionaries = (context: BrowserContext) => {
    const requested: string[] = [];
    context.on("request", (request) => {
        if (request.resourceType() === "script") return;
        const name = /\/([a-z]+_dict)[^/]*\.gz(?:\?|$)/.exec(request.url())?.[1];
        if (name) requested.push(name);
    });
    return requested;
};

/** How many parts the fake Sinsy has sung so far. */
const sinsySings = async (page: Page) =>
    (
        await page.evaluate(
            (key) => (globalThis as unknown as Record<string, string[] | undefined>)[key] ?? [],
            SINSY_CALLS
        )
    ).filter((call) => call === "sing").length;

/** axe's findings once a dialog's fade-in has ended (mid-fade text is partly transparent). */
const scanDialog = async (page: Page) => {
    await page.waitForFunction(() =>
        document.getAnimations().every((animation) => {
            const target = (animation.effect as KeyframeEffect | null)?.target;
            return animation.playState !== "running" || !target?.closest(".MuiModal-root");
        })
    );
    return axeViolations(page);
};

/** Pick a language in the open list by typing part of its name. */
const pickLanguage = async (page: Page, dialogName: string, search: string, name: string) => {
    const dialog = page.getByRole("dialog", { name: dialogName, exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("textbox", { name: "Search languages" }).fill(search);
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toBeHidden();
};

const languagesDialog = (page: Page) => page.getByRole("dialog", { name: "Lyrics languages", exact: true });

const closeWithDone = async (page: Page) => {
    await languagesDialog(page).getByRole("button", { name: "Done", exact: true }).click();
    await expect(languagesDialog(page)).toBeHidden();
};

/** What is too wide for the dialog, which should scroll only up and down. */
const sidewaysScroll = (page: Page) =>
    languagesDialog(page).evaluate((dialog) =>
        [dialog, ...dialog.querySelectorAll<HTMLElement>("*")]
            .filter(
                (element) =>
                    element.scrollWidth > element.clientWidth + 1 &&
                    ["auto", "scroll"].includes(getComputedStyle(element).overflowX)
            )
            .map((element) => element.className)
    );

test("the song's language and some bars' own, on any voice", async ({ page, context }) => {
    const errors = collectPageErrors(page);
    const dictionaries = watchDictionaries(context);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    // A wrong guess matters in every voice, so the line is there with the default voices too.
    const row = page.getByText("The lyrics are sung in");
    await expect(row).toHaveText("The lyrics are sung in English (Great Britain) (guessed from the lyrics)");
    const open = page.getByRole("button", { name: "Lyrics languages", exact: true });
    expect((await open.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET);
    await open.click();
    const dialog = languagesDialog(page);
    await expect(dialog).toBeVisible();
    expect(await scanDialog(page), "the dialog").toEqual([]);
    expect(await targetProblems(page, { within: '[aria-label="Words by bar"]' })).toEqual([]);
    expect(await sidewaysScroll(page)).toEqual([]);

    await dialog.getByRole("button", { name: /^Song sung in/ }).click();
    await expect(page.getByRole("dialog", { name: "Song’s language", exact: true })).toBeVisible();
    expect(await scanDialog(page), "the list of languages").toEqual([]);
    expect(await targetProblems(page, { within: 'ul[aria-label="Languages"]' })).toEqual([]);
    await pickLanguage(page, "Song’s language", "spanish", "Spanish (Spain)");

    // Two bars, one press each, for every part.
    const words = dialog.getByRole("group", { name: "Words by bar", exact: true });
    await words.getByRole("button", { name: "Bar 3", exact: true }).click();
    await words.getByRole("button", { name: "Bar 4", exact: true }).click();
    await expect(dialog.getByRole("heading", { name: "Bars 3 to 4", exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "All parts", exact: true })).toHaveAttribute("aria-pressed", "true");
    // The controls for them are on the screen, wherever the words are scrolled to.
    await expect(dialog.getByRole("button", { name: "Other…", exact: true })).toBeInViewport({ ratio: 1 });
    expect(await scanDialog(page), "the dialog with bars selected").toEqual([]);
    expect(
        await targetProblems(page, { within: 'section:has([aria-label="Clear the selection"])' }),
        "the selection's controls"
    ).toEqual([]);
    expect(await sidewaysScroll(page)).toEqual([]);
    await dialog.getByRole("button", { name: "Other…", exact: true }).click();
    await pickLanguage(page, "Sing in: Bars 3 to 4", "german", "German");
    await expect(dialog.getByRole("status")).toHaveText("Bars 3 to 4: German.");
    await expect(words.getByRole("button", { name: "Bar 3, German", exact: true })).toBeVisible();
    expect(dictionaries, "nothing is sung before Done").toEqual([]);

    await closeWithDone(page);
    await expect(open).toBeFocused();
    await expect(row).toHaveText("The lyrics are sung in Spanish (Spain), with 1 change");
    await app.waitAllReady();
    expect(new Set(dictionaries)).toEqual(new Set(["es_dict", "de_dict"]));
    expect(await sinsySings(page), "no part is on Sinsy").toBe(0);
    expect(errors).toEqual([]);
});

test("a part's own language sings only that part again", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    await app.setVoice("Bass", "sinsy");
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(1);
    await app.setVoice("Tenor", "sinsy");
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(2);
    await app.waitAllReady();

    // From the part's menu, with its words shown.
    const item = (await app.openPartMenu("Tenor")).getByRole("menuitem", { name: /^Lyrics languages/ });
    await expect(item).toContainText("English (Great Britain)");
    await item.click();
    const dialog = languagesDialog(page);
    await expect(dialog.getByRole("combobox", { name: "Lyrics of" })).toHaveText("Tenor");
    await dialog.getByRole("button", { name: "Select all", exact: true }).click();
    await dialog.getByRole("button", { name: "Tenor only", exact: true }).click();
    await dialog.getByRole("button", { name: "Other…", exact: true }).click();
    await pickLanguage(page, "Sing in: Whole part", "german", "German");
    await closeWithDone(page);
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(3);
    await app.waitAllReady();
    await expect((await app.openPartMenu("Tenor")).getByRole("menuitem", { name: /^Lyrics languages/ })).toContainText(
        "with 1 change"
    );
    await page.keyboard.press("Escape");
    await expect(
        (await app.openPartMenu("Bass")).getByRole("menuitem", { name: /^Lyrics languages/ })
    ).not.toContainText("change");
    await page.keyboard.press("Escape");
    await expect(await app.openConversionDetails("Tenor")).toContainText("voice de");
    await page.keyboard.press("Escape");
    expect(await sinsySings(page), "the bass isn't sung again").toBe(3);
    expect(errors).toEqual([]);
});

test("a word in other letters is sung in their language, or in the one picked for it", async ({ page, context }) => {
    const errors = collectPageErrors(page);
    const dictionaries = watchDictionaries(context);
    const app = new AppPage(page);
    await app.open();
    await app.uploadScoreText(
        "mixed.musicxml",
        readFileSync(FIXTURES.satbShort, "utf8").replace(/<text>song<\/text>/g, "<text>שִׁיר</text>")
    );
    await app.waitAllReady();
    await app.setVoice("Soprano", "sinsy");
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(1);
    await app.waitReady("Soprano");
    expect(new Set(dictionaries)).toEqual(new Set(["he_dict"]));

    await (await app.openPartMenu("Soprano")).getByRole("menuitem", { name: /^Lyrics languages/ }).click();
    const dialog = languagesDialog(page);
    const words = dialog.getByRole("group", { name: "Words by bar", exact: true });
    await words.getByRole("button", { name: "שִׁיר, Hebrew, bar 3", exact: true }).click();
    await expect(dialog.getByRole("button", { name: "Soprano only", exact: true })).toHaveAttribute(
        "aria-pressed",
        "true"
    );
    expect(await scanDialog(page), "the dialog with a word selected").toEqual([]);
    await dialog.getByRole("button", { name: "Other…", exact: true }).click();
    await pickLanguage(page, "Sing in: “שִׁיר”, bar 3", "spanish", "Spanish (Spain)");
    await expect(words.getByRole("button", { name: "שִׁיר, Spanish (Spain), bar 3", exact: true })).toBeVisible();
    // Keyboard and screen reader users are among the words again.
    await expect(words.locator(":focus")).toHaveCount(1);

    await closeWithDone(page);
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(2);
    await app.waitReady("Soprano");
    expect(dictionaries).toContain("es_dict");
    await expect(await app.openConversionDetails("Soprano")).toContainText("voice es");
    await page.keyboard.press("Escape");
    expect(errors).toEqual([]);
});
