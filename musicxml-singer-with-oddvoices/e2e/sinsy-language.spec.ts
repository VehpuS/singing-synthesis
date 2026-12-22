import { readFileSync } from "node:fs";

import { expect, test, type BrowserContext } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: sinsy-languages, "Language data on demand" (task 6.1, fast lane). A score whose lyrics are Hebrew, with two
// parts on "sinsy", downloads the Hebrew dictionary once; an English score downloads none, since English is packed into
// the module. The fast lane's fake Sinsy downloads dictionaries as the real worker does. "Edit lyrics" on a Sinsy part
// shows the score's Hebrew syllables (sinsy-languages L.1), and a part left on oddvoices says it sings them on "ah"
// (L.2).

/** satb-short with every syllable written in Hebrew, so the score is guessed to be Hebrew. */
const HEBREW_SCORE = readFileSync(FIXTURES.satbShort, "utf8").replace(/<text>[^<]*<\/text>/g, "<text>לָה</text>");

/**
 * Every eSpeak NG dictionary downloaded so far, by its file name (`he_dict.gz`). The dev server also serves each
 * dictionary's asset URL as a small script (`he_dict.gz?url`), which is not a download, so scripts are left out.
 */
const watchDictionaries = (context: BrowserContext) => {
    const requested: string[] = [];
    context.on("request", (request) => {
        if (request.resourceType() === "script") return;
        const name = /\/([a-z]+_dict)[^/]*\.gz(?:\?|$)/.exec(request.url())?.[1];
        if (name) requested.push(name);
    });
    return requested;
};

test("a Hebrew score's Sinsy parts download the Hebrew dictionary once", async ({ page, context }) => {
    const errors = collectPageErrors(page);
    const dictionaries = watchDictionaries(context);
    const app = new AppPage(page);
    await app.open();
    await app.uploadScoreText("hebrew.musicxml", HEBREW_SCORE);
    await app.waitAllReady();
    // The oddvoices parts already need it, for their words' pronunciation (oddvoices-other-scripts 4.1).
    expect(dictionaries, "the Hebrew dictionary, once for the oddvoices parts").toEqual(["he_dict"]);
    await expect(app.nonLatinLyricsNote("Bass"), "the note on an oddvoices part's Hebrew words").toBeVisible();

    for (const part of ["Bass", "Tenor"]) {
        const before = await app.playedAudioSha256(part);
        await app.setVoice(part, "sinsy");
        await expect.poll(() => app.voice(part)).toBe("sinsy");
        await expect.poll(() => app.playedAudioSha256(part), { timeout: 60_000 }).not.toBe(before);
        await app.waitReady(part);
    }

    expect(dictionaries, "the Hebrew dictionary, still once").toEqual(["he_dict"]);
    await expect(app.nonLatinLyricsNote("Bass"), "Sinsy sings the Hebrew words").toHaveCount(0);
    await expect(app.nonLatinLyricsNote("Soprano")).toBeVisible();
    expect((await app.lyrics("Bass")).split(" ")[0]).toBe("לָה");
    expect(errors).toEqual([]);
});

test("an English score's Sinsy part downloads no dictionary", async ({ page, context }) => {
    const errors = collectPageErrors(page);
    const dictionaries = watchDictionaries(context);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    const before = await app.playedAudioSha256("Bass");
    await app.setVoice("Bass", "sinsy");
    await expect.poll(() => app.voice("Bass")).toBe("sinsy");
    await expect.poll(() => app.playedAudioSha256("Bass"), { timeout: 60_000 }).not.toBe(before);
    await app.waitReady("Bass");

    expect(dictionaries).toEqual([]);
    expect(errors).toEqual([]);
});

test("a Hebrew word in an English score downloads the Hebrew dictionary for that word (sinsy-languages 5.4)", async ({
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

    const before = await app.playedAudioSha256("Soprano");
    await app.setVoice("Soprano", "sinsy");
    await expect.poll(() => app.playedAudioSha256("Soprano"), { timeout: 60_000 }).not.toBe(before);
    await app.waitReady("Soprano");

    await expect(page.getByText("Sinsy sings the lyrics in")).toContainText("English (Great Britain)");
    expect(dictionaries).toEqual(["he_dict"]);
    expect((await app.lyrics("Soprano")).split(" ")).toContain("שִׁיר");
    expect(errors).toEqual([]);
});
