import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { bandDb, parseWav } from "./helpers/audio-analysis";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, "Each note sings its own syllable" (oddvoices-words-on-time). Real synthesis: the engine
// reads "tion" as two syllables and "heaven" is two on one note, and either made every later word come a note late.

const note = (text: string, syllabic: string) =>
    "<note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>1</voice>" +
    `<lyric><syllabic>${syllabic}</syllabic><text>${text}</text></lyric></note>`;
/** A one-part score of one-second notes on A3. */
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
