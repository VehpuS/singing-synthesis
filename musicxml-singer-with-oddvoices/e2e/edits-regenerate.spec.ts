import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { parseWav, rmsDbfs } from "./helpers/audio-analysis";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, "Edits regenerate the part" (full lane, real synthesis). A part counts as regenerated
// when the audio it plays changes; then its downloads must match the edit.

const PART = "Soprano";

async function openSatbShort(app: AppPage) {
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady(150_000);
}

test("editing a part's lyrics regenerates it with the new lyrics @full", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await openSatbShort(app);
    const before = await app.playedAudioSha256(PART);
    const newLyrics = "Ring we now a song of light ring the bells through day and night sing on";

    await app.editLyrics(PART, newLyrics);

    await expect.poll(() => app.playedAudioSha256(PART), { timeout: 60_000 }).not.toBe(before);
    await app.waitReady(PART);
    const json = JSON.parse(await readFile((await (await app.downloadJson(PART)).path())!, "utf8"));
    expect(json.lyrics).toBe(newLyrics);
    const wav = parseWav(await readFile((await (await app.downloadAudio(PART)).path())!));
    expect(wav.duration).toBeCloseTo(16, 1);
    expect(rmsDbfs(wav.samples), "the new audio is not silent").toBeGreaterThan(-40);
    expect(errors).toEqual([]);
});

test("changing a part's voice regenerates it with that voice @full @nightly", async ({ page }, testInfo) => {
    // Same layout bug as page-object.spec.ts: the voice select cannot be tapped at 390 px wide
    // (responsive-layout-and-design-tokens follow-up F.1). Remove when fixed; Playwright reports it then.
    test.fail(
        testInfo.project.name.endsWith("phone-portrait"),
        "voice select unreachable at 390 px (layout follow-up)"
    );

    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await openSatbShort(app);
    const before = await app.playedAudioSha256(PART);

    await app.setVoice(PART, "cicada");

    expect(await app.voice(PART)).toBe("cicada");
    await expect.poll(() => app.playedAudioSha256(PART), { timeout: 120_000 }).not.toBe(before);
    await app.waitReady(PART);
    const wav = parseWav(await readFile((await (await app.downloadAudio(PART)).path())!));
    expect(wav.duration).toBeCloseTo(16, 1);
    expect(rmsDbfs(wav.samples), "the new audio is not silent").toBeGreaterThan(-40);
    expect(errors).toEqual([]);
});
