import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { parseWav, rmsDbfs } from "./helpers/audio-analysis";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: sinsy-languages, "Language data on demand" (task 6.2, full lane, real synthesis). A part sung in Hebrew by the
// real Sinsy module, with the Hebrew dictionary downloaded on demand, lasts as long as the score (the soprano, sung on
// "ah" by oddvoices, within 20 ms per minute of audio) and sings from the score's first beat.

/** satb-short with every syllable written in Hebrew, so the score is guessed to be Hebrew. */
const hebrewScore = async () =>
    (await readFile(FIXTURES.satbShort, "utf8")).replace(/<text>[^<]*<\/text>/g, "<text>לָה</text>");

test("the alto sung in Hebrew on Sinsy keeps the score's length and starts on its first beat @full", async ({
    page,
}) => {
    test.setTimeout(300_000);
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.uploadScoreText("hebrew.musicxml", await hebrewScore());
    await app.waitAllReady(150_000);
    const readAudio = async (part: string) => readFile((await (await app.downloadAudio(part)).path())!);

    const airAlto = await app.playedAudioSha256("Alto");
    await app.setVoice("Alto", "sinsy");
    await expect.poll(() => app.playedAudioSha256("Alto"), { timeout: 120_000 }).not.toBe(airAlto);
    await app.waitReady("Alto");
    expect((await app.lyrics("Alto")).split(" ")[0], "the alto sings the score's Hebrew").toBe("לָה");

    const soprano = parseWav(await readAudio("Soprano"));
    const alto = parseWav(await readAudio("Alto"));
    const tolerance = (0.02 * Math.max(soprano.duration, alto.duration)) / 60;
    expect(
        Math.abs(alto.duration - soprano.duration),
        `alto ${alto.duration} s, soprano ${soprano.duration} s`
    ).toBeLessThanOrEqual(tolerance);
    const firstHalfSecond = (wav: typeof alto) => rmsDbfs(wav.samples, 0, Math.round(wav.sampleRate / 2));
    expect(firstHalfSecond(alto), "the Hebrew alto sings at the start").toBeGreaterThan(-40);
    expect(rmsDbfs(alto.samples), "the Hebrew alto is not silent").toBeGreaterThan(-40);
    expect(errors).toEqual([]);
});
