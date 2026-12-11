import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

import { expect, test } from "@playwright/test";

import { FIXTURES, SATB_SHORT_PINNED } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, "Downloads match what was generated". Runs in both lanes (@both): fake synthesis in the
// fast lane, real in the full lane.

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/**
 * JSON with numbers rounded to 9 decimals: the browser's and Node's `Math.pow` can differ in the last digit of a
 * frequency (783.9908719634986 in Node, …985 in Chromium), far below anything audible.
 */
const rounded = (value: unknown): unknown =>
    JSON.parse(JSON.stringify(value), (_, v) => (typeof v === "number" ? Number(v.toFixed(9)) : v));

test("each part downloads as <part>.wav, identical to what plays, and <part>.json, its pinned conversion @both", async ({
    page,
}) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady(150_000);

    for (const { splitParams, output } of SATB_SHORT_PINNED) {
        const part = splitParams.partName;
        const wav = await app.downloadAudio(part);
        expect(wav.suggestedFilename()).toBe(`${part}.wav`);
        expect(sha256(await readFile((await wav.path())!)), `${part}.wav is what plays`).toBe(
            await app.playedAudioSha256(part)
        );

        const json = await app.downloadJson(part);
        expect(json.suggestedFilename()).toBe(`${part}.json`);
        expect(rounded(JSON.parse(await readFile((await json.path())!, "utf8"))), `${part}.json`).toEqual(
            rounded(output)
        );
    }
    expect(errors).toEqual([]);
});

test("a part split by chords downloads with its chord level in the file names @both", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.chordExample);
    await app.waitAllReady(150_000);

    for (const level of [1, 2, 3]) {
        const part = `Piano - chord level ${level}/3`;
        const wav = await app.downloadAudio(part);
        expect(wav.suggestedFilename()).toBe(`Piano_chord-level_${level}-3.wav`);
        expect(sha256(await readFile((await wav.path())!))).toBe(await app.playedAudioSha256(part));
        expect((await app.downloadJson(part)).suggestedFilename()).toBe(`Piano_chord-level_${level}-3.json`);
    }
});

test("a part with two voices downloads each voice with its voice number in the file names @both", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.twoVoices);
    expect(await app.partNames()).toEqual(["Women (voice 1)", "Women (voice 2)"]);
    await app.waitAllReady(150_000);

    const lyricsByVoice: Record<number, string> = { 1: "high and bright skies", 2: "low and deep seas" };
    for (const voice of [1, 2]) {
        const part = `Women (voice ${voice})`;
        const wav = await app.downloadAudio(part);
        expect(wav.suggestedFilename()).toBe(`Women_(voice_${voice}).wav`);
        expect(sha256(await readFile((await wav.path())!))).toBe(await app.playedAudioSha256(part));

        const json = await app.downloadJson(part);
        expect(json.suggestedFilename()).toBe(`Women_(voice_${voice}).json`);
        expect(JSON.parse(await readFile((await json.path())!, "utf8")).lyrics.trim()).toBe(lyricsByVoice[voice]);
    }
    expect(errors).toEqual([]);
});
