import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { parseWav, rmsDbfs } from "./helpers/audio-analysis";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: synthesis-engines, "Mixed engines stay together" and "Regenerate unchanged part" (sinsy-wasm-engine 5.3, full
// lane, real synthesis). The alto sung by the real Sinsy module lasts as long as the soprano sung by oddvoices, within
// 20 ms per minute of audio, both start singing at the score's start, and switching the alto away and back gives the
// same bytes.

test("the alto on Sinsy keeps time with the soprano, and comes back byte-identical @full", async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady(150_000);
    const readAudio = async (part: string) => readFile((await (await app.downloadAudio(part)).path())!);

    const airAlto = await app.playedAudioSha256("Alto");
    await app.setVoice("Alto", "sinsy");
    await expect.poll(() => app.playedAudioSha256("Alto"), { timeout: 120_000 }).not.toBe(airAlto);
    await app.waitReady("Alto");
    const firstSinsy = await readAudio("Alto");

    const soprano = parseWav(await readAudio("Soprano"));
    const alto = parseWav(firstSinsy);
    const tolerance = 0.02 * Math.max(soprano.duration, alto.duration) / 60;
    expect(Math.abs(alto.duration - soprano.duration), `alto ${alto.duration} s, soprano ${soprano.duration} s`).toBeLessThanOrEqual(
        tolerance
    );
    // Both parts sing from the score's first beat.
    const firstHalfSecond = (wav: typeof alto) => rmsDbfs(wav.samples, 0, Math.round(wav.sampleRate / 2));
    expect(firstHalfSecond(soprano), "the soprano sings at the start").toBeGreaterThan(-40);
    expect(firstHalfSecond(alto), "the alto sings at the start").toBeGreaterThan(-40);
    expect(rmsDbfs(alto.samples), "the Sinsy alto is not silent").toBeGreaterThan(-40);

    const sinsyAlto = await app.playedAudioSha256("Alto");
    await app.setVoice("Alto", "air");
    await expect.poll(() => app.playedAudioSha256("Alto"), { timeout: 120_000 }).not.toBe(sinsyAlto);
    await app.waitReady("Alto");
    await app.setVoice("Alto", "sinsy");
    await expect.poll(() => app.playedAudioSha256("Alto"), { timeout: 120_000 }).toBe(sinsyAlto);
    await app.waitReady("Alto");
    expect(Buffer.compare(await readAudio("Alto"), firstSinsy), "the alto's WAV is byte-identical").toBe(0);
    expect(errors).toEqual([]);
});
