import { readFile } from "node:fs/promises";

import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { SINSY_CALLS } from "../src/sinsy/fakeSinsyClient";
import { FIXTURES } from "./fixtures/index";
import { parseWav, rmsDbfs } from "./helpers/audio-analysis";
import { axeViolations } from "./helpers/axe";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: synthesis-engines, "oddvoices voices sing non-English words with their own sounds" (oddvoices-other-scripts,
// task 4.3). An oddvoices part whose words aren't English asks Sinsy's engine once for their pronunciation, downloads
// the language's dictionary once, says on its card that it sings them with English sounds, and sings; when the
// pronunciation can't be loaded, it sings anyway and its card says so, with Retry. An English score asks for nothing.

/** satb-short with every syllable written as `syllable`, optionally tagged with a language. */
const scoreWith = async (syllable: string, lang?: string) =>
    (await readFile(FIXTURES.satbShort, "utf8")).replace(
        /<text>[^<]*<\/text>/g,
        lang ? `<text xml:lang="${lang}">${syllable}</text>` : `<text>${syllable}</text>`
    );

/** Every eSpeak NG dictionary downloaded so far (`he_dict`); the dev server's `?url` scripts are left out. */
const watchDictionaries = (context: BrowserContext) => {
    const requested: string[] = [];
    context.on("request", (request) => {
        if (request.resourceType() === "script") return;
        const name = /\/([a-z]+_dict)[^/]*\.gz(?:\?|$)/.exec(request.url())?.[1];
        if (name) requested.push(name);
    });
    return requested;
};

/** What the fake Sinsy engine was asked to do, in order ("start", "phonemes", "sing"...). */
const sinsyCalls = (page: Page) =>
    page.evaluate((key) => (globalThis as unknown as Record<string, string[] | undefined>)[key] ?? [], SINSY_CALLS);

const PARTS = ["Soprano", "Alto", "Tenor", "Bass"];

test("an oddvoices choir sings Hebrew words with their pronunciation, fetched once", async ({ page, context }) => {
    const errors = collectPageErrors(page);
    const dictionaries = watchDictionaries(context);
    const app = new AppPage(page);
    await app.open();
    await app.uploadScoreText("hebrew.musicxml", await scoreWith("לָה"));
    await app.waitAllReady();

    expect((await sinsyCalls(page)).filter((call) => call === "phonemes"), "one request for all four parts").toEqual([
        "phonemes",
    ]);
    expect(await sinsyCalls(page), "Sinsy sings no part").not.toContain("sing");
    expect(dictionaries).toEqual(["he_dict"]);
    for (const part of PARTS) await expect(app.nonLatinLyricsNote(part)).toBeVisible();
    expect(await axeViolations(page, { include: "main" }), "the parts with their notes").toEqual([]);

    // The lyrics language matters to these oddvoices parts, so it shows above them and in each part's menu (task 4.5).
    await expect(page.getByText("The lyrics are sung in")).toContainText("Hebrew");
    const menu = await app.openPartMenu("Alto");
    await expect(menu.getByRole("menuitem", { name: /^Lyrics language/ })).toContainText("Hebrew, as the score");
    await page.keyboard.press("Escape");

    // The note fits its card at this viewport.
    const note = app.nonLatinLyricsNote("Soprano");
    const [noteBox, cardBox] = await Promise.all([note.boundingBox(), app.part("Soprano").boundingBox()]);
    expect(noteBox!.x + noteBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width + 0.5);
    expect(errors).toEqual([]);
});

test("Spanish words in Latin letters are pronounced too; an English score asks for nothing", async ({
    page,
    context,
}) => {
    const errors = collectPageErrors(page);
    const dictionaries = watchDictionaries(context);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    expect(await sinsyCalls(page), "no Sinsy for an English score").toEqual([]);
    for (const part of PARTS) await expect(app.nonLatinLyricsNote(part)).toHaveCount(0);

    await app.uploadScoreText("spanish.musicxml", await scoreWith("can", "es"));
    await app.waitAllReady();
    expect((await sinsyCalls(page)).filter((call) => call === "phonemes")).toEqual(["phonemes"]);
    expect(dictionaries).toEqual(["es_dict"]);
    await expect(app.nonLatinLyricsNote("Alto")).toBeVisible();
    expect(errors).toEqual([]);
});

test("a part whose words can't be pronounced sings anyway, says so, and tries again on Retry", async ({
    page,
    context,
}) => {
    const errors = collectPageErrors(page);
    let blocked = true;
    await context.route(/he_dict[^/]*\.gz/, (route) =>
        blocked && route.request().resourceType() !== "script" ? route.abort() : route.continue()
    );
    const app = new AppPage(page);
    await app.open();
    await app.uploadScoreText("hebrew.musicxml", await scoreWith("לָה"));
    await app.waitAllReady();

    const failure = app.part("Alto").getByText(/couldn.t load how to pronounce this part.s words/);
    await expect(failure).toBeVisible();
    await expect(app.nonLatinLyricsNote("Alto")).toHaveCount(0);
    expect(await axeViolations(page, { include: "main" }), "the card with its warning").toEqual([]);

    blocked = false;
    await app.part("Alto").getByRole("button", { name: "Retry pronunciation for Alto", exact: true }).click();
    await expect(failure).toHaveCount(0);
    await expect(app.nonLatinLyricsNote("Alto")).toBeVisible();
    await app.waitReady("Alto");
    // The failed downloads are the browser's own console errors, not the app's.
    expect(errors.filter((error) => !/he_dict|Failed to fetch|net::ERR_FAILED/.test(error))).toEqual([]);
});

test("the alto sings Hebrew words on an oddvoices voice with sound from start to end @full", async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.uploadScoreText("hebrew.musicxml", await scoreWith("לָה"));
    await app.waitAllReady(150_000);
    await expect(app.nonLatinLyricsNote("Alto")).toBeVisible();
    const alto = parseWav(await readFile((await (await app.downloadAudio("Alto")).path())!));
    const half = Math.round(alto.sampleRate / 2);
    expect(rmsDbfs(alto.samples, 0, half), "the alto sings at the start").toBeGreaterThan(-40);
    expect(rmsDbfs(alto.samples), "the alto is not silent").toBeGreaterThan(-40);
    expect(errors).toEqual([]);
});
