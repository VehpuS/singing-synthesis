import { readFileSync } from "node:fs";

import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { SINSY_CALLS } from "../src/sinsy/fakeSinsyClient";
import { FIXTURES } from "./fixtures/index";
import { axeViolations } from "./helpers/axe";
import { collectPageErrors } from "./helpers/page-errors";
import { MIN_TARGET, targetProblems } from "./helpers/targets";
import { AppPage } from "./pages/app";

// Spec: sinsy-languages, "Choosing the lyrics language" (task 5.2, fast lane). While a part is sung by Sinsy, a row
// above the parts names the score's lyrics language and opens a searchable picker. Changing it sings again only the
// Sinsy parts that follow the score, and downloads that language's dictionary. A part can have its own language, from
// its "More actions" menu, which a later change of the score's language leaves alone.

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

/** Pick a language in the open picker by typing part of its name. */
const pickLanguage = async (page: Page, dialogName: string, search: string, name: string) => {
    const dialog = page.getByRole("dialog", { name: dialogName, exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("textbox", { name: "Search languages" }).fill(search);
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toBeHidden();
};

test("the score's language and a part's own language choose what Sinsy sings in", async ({ page, context }) => {
    const errors = collectPageErrors(page);
    const dictionaries = watchDictionaries(context);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    const row = page.getByText("Sinsy sings the lyrics in");
    await expect(row, "no language row while no part is sung by Sinsy").toHaveCount(0);

    await app.setVoice("Bass", "sinsy");
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(1);
    await app.waitReady("Bass");
    await expect(row).toHaveText("Sinsy sings the lyrics in English (Great Britain) (guessed from the lyrics)");

    const change = await page.getByRole("button", { name: "Change lyrics language", exact: true }).boundingBox();
    expect(change?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET);

    // The score's language: only the Sinsy part sings again, in Spanish.
    const soprano = await app.playedAudioSha256("Soprano");
    await page.getByRole("button", { name: "Change lyrics language", exact: true }).click();
    expect(await scanDialog(page), "the language picker").toEqual([]);
    expect(await targetProblems(page, { within: 'ul[aria-label="Languages"]' })).toEqual([]);
    await pickLanguage(page, "Lyrics language", "spanish", "Spanish (Spain)");
    await expect(row).toHaveText("Sinsy sings the lyrics in Spanish (Spain)");
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(2);
    await app.waitAllReady();
    expect(dictionaries).toEqual(["es_dict"]);
    // The oddvoices parts now sing their words in Spanish too (oddvoices-other-scripts), but the fake oddvoices sings
    // a tone that doesn't depend on the words.
    expect(await app.playedAudioSha256("Soprano"), "an oddvoices part keeps its notes").toBe(soprano);
    await expect(page.getByRole("button", { name: "Change lyrics language", exact: true })).toBeFocused();

    // A second Sinsy part follows the score, then gets its own language from its menu.
    await app.setVoice("Tenor", "sinsy");
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(3);
    await app.waitReady("Tenor");
    const menu = await app.openPartMenu("Tenor");
    const item = menu.getByRole("menuitem", { name: /^Lyrics language/ });
    await expect(item).toContainText("Spanish (Spain), as the score");
    await item.click();
    await pickLanguage(page, "Lyrics language: Tenor", "german", "German");
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(4);
    await app.waitReady("Tenor");
    expect(dictionaries).toEqual(["es_dict", "de_dict"]);

    // A new score language leaves the part with its own language alone.
    await page.getByRole("button", { name: "Change lyrics language", exact: true }).click();
    await pickLanguage(page, "Lyrics language", "french", "French (France)");
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(5);
    await app.waitAllReady();
    expect(dictionaries).toEqual(["es_dict", "de_dict", "fr_dict"]);
    await expect((await app.openPartMenu("Tenor")).getByRole("menuitem", { name: /^Lyrics language/ })).toContainText(
        "German"
    );
    await page.keyboard.press("Escape");
    expect(errors).toEqual([]);
});

test("a word tapped in Edit lyrics is sung in the language picked for it (sinsy-languages 5.5)", async ({
    page,
    context,
}) => {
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
    expect(dictionaries).toEqual(["he_dict"]);

    // The dialog lists each word with the language it is sung in; a word button is a full-size target.
    await app.openLyricsEditor("Soprano");
    const dialog = app.lyricsDialog("Soprano");
    const words = dialog.getByRole("list", { name: "Language of each word" });
    await expect(words.getByRole("button", { name: "שִׁיר: Hebrew", exact: true }).first()).toBeVisible();
    expect(await scanDialog(page), "the lyrics dialog with its word list").toEqual([]);
    expect(await targetProblems(page, { within: '[role="dialog"] section ul' })).toEqual([]);

    // Tapping the Hebrew word picks its language; focus comes back to the word, which now says Spanish.
    await words.getByRole("button", { name: "שִׁיר: Hebrew", exact: true }).first().click();
    const picker = page.getByRole("dialog", { name: "Language of “שִׁיר”", exact: true });
    await expect(picker.getByRole("button", { name: "Automatic (Hebrew)", exact: true })).toHaveAttribute(
        "aria-current",
        "true"
    );
    expect(await scanDialog(page), "the word's language picker").toEqual([]);
    await pickLanguage(page, "Language of “שִׁיר”", "spanish", "Spanish (Spain)");
    await expect(
        words.getByRole("button", { name: "שִׁיר: Spanish (Spain), chosen by you", exact: true }).first()
    ).toBeFocused();

    // Saving sings the part again, with the Spanish dictionary for that word.
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => sinsySings(page), { timeout: 60_000 }).toBe(2);
    await app.waitReady("Soprano");
    expect(dictionaries).toContain("es_dict");
    const details = await app.openConversionDetails("Soprano");
    await expect(details).toContainText("voice es");
    await page.keyboard.press("Escape");
    expect(errors).toEqual([]);
});
