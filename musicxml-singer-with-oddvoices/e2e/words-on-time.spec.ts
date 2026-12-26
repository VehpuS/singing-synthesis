import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { type Wav, bandDb, parseWav, rmsBetween, windowedRms } from "./helpers/audio-analysis";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, "Each note sings its own syllable" (oddvoices-words-on-time). Real synthesis: the engine
// reads "tion" as two syllables and "heaven" is two on one note, and either made every later word come a note late. It
// also put a silence around each piece of a split word, which swallowed the "l" of "ce-le-bra-tion", and gave the end of
// "our" so little time that it was all fade.

const note = (text: string, syllabic: string, beats = 1) =>
    `<note><pitch><step>A</step><octave>3</octave></pitch><duration>${beats}</duration><voice>1</voice>` +
    `<lyric><syllabic>${syllabic}</syllabic><text>${text}</text></lyric></note>`;
/** A one-part score of notes on A3, a second a beat. */
const score = (...notes: string[]) => `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
<part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list>
<part id="P1"><measure number="1">
<attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes>
<direction><sound tempo="60"/></direction>
${notes.join("\n")}
</measure></part>
</score-partwise>`;

const SCORES = {
    "a split word that the engine misreads": [note("sta", "begin"), note("tion", "end"), note("me", "single")],
    "two syllables on one note": [note("heaven", "single"), note("me", "single")],
};

for (const [name, notes] of Object.entries(SCORES)) {
    test(`the word after ${name} is sung on its own note @full`, async ({ page }) => {
        const errors = collectPageErrors(page);
        const app = new AppPage(page);
        await app.open();
        await app.uploadScoreText("words-on-time.musicxml", score(...notes));
        await app.waitAllReady(150_000);

        const wav = parseWav(await readFile((await (await app.downloadAudio("Voice")).path())!));
        // The "ee" of "me" has as much sound around 2500 Hz as around 1000 Hz (0 dB). The end of the word before, sung
        // there instead, had 16 to 27 dB less.
        const [from, to] = [notes.length - 0.7, notes.length - 0.3];
        const brightness = bandDb(wav, from, to, 1900, 3200) - bandDb(wav, from, to, 600, 1500);
        expect(brightness, "the last note sings “ee”").toBeGreaterThan(-8);
        expect(errors).toEqual([]);
    });
}

/** The levels, in dBFS, of the 50 ms windows between two times, quietest first. */
const levels = (wav: Wav, from: number, to: number) =>
    rmsBetween(windowedRms(wav, 0.05), from, to, 0.05)
        .map(({ dbfs }) => dbfs)
        .sort((a, b) => a - b);
const median = (values: number[]) => values[Math.floor(values.length / 2)];

test("a split word is sung joined up, and the end of a word on one note is heard @full", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.uploadScoreText(
        "words-joined-up.musicxml",
        score(
            ...[note("ce", "begin"), note("le", "middle"), note("bra", "middle"), note("tion", "end")],
            ...[note("our", "single", 2), note("me", "single")]
        )
    );
    await app.waitAllReady(150_000);
    const wav = parseWav(await readFile((await (await app.downloadAudio("Voice")).path())!));

    // From "ce" into "le": 8 dB down in the "l". With a silence between them it was 34 dB.
    const joint = levels(wav, 0.6, 1.1)[0] - median(levels(wav, 1.2, 1.5));
    expect(joint, "“ce” leads into “le” with no silence").toBeGreaterThan(-20);
    // The last half second of "our", before it fades: at most 7 dB down. It was up to 25 dB.
    const ending = levels(wav, 5.5, 5.8)[0] - median(levels(wav, 4.5, 5));
    expect(ending, "the “er” of “our” is heard").toBeGreaterThan(-15);
    expect(errors).toEqual([]);
});
