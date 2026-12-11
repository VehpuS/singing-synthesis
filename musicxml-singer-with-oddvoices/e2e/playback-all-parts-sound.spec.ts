import { expect, test } from "@playwright/test";

import { fakeToneForPart } from "../src/oddvoices/fakeOddvoicesClient";
import { FIXTURES, SATB_SHORT_PINNED } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { type ProbeFrame, hasTone, installOutputProbe, pageNow, readProbe } from "./helpers/output-probe";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, "Playback plays all parts" (fast lane). With fake synthesis each part is one tone, so
// "all parts sound together" means every part's tone is present in the same 50 ms frames of what the page outputs.

/** The tone the fake synthesizer plays for each part of satb-short (C5, E4, G3, C3). */
const PART_TONES = SATB_SHORT_PINNED.map(({ splitParams, output }) => ({
    part: splitParams.partName,
    frequency: fakeToneForPart(output).frequency,
}));
const FREQUENCIES = PART_TONES.map((t) => t.frequency);

const allPartsSound = (frame: ProbeFrame) => FREQUENCIES.every((f) => hasTone(frame, f));
const anyPartSounds = (frame: ProbeFrame) => FREQUENCIES.some((f) => hasTone(frame, f));

test.beforeEach(async ({ browserName }) => {
    // Today's players are <audio> elements, heard through captureStream(), which WebKit lacks. After
    // multitrack-web-audio-playback the probe hears the Web Audio path, and this scenario runs on WebKit too.
    test.skip(browserName === "webkit", "media-element path needs captureStream() (Chromium only)");
});

test("play sounds every part together within 300 ms, and pause silences them", async ({ page }) => {
    const errors = collectPageErrors(page);
    await installOutputProbe(page, { frequencies: FREQUENCIES });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    const pressedPlayAt = await pageNow(page);
    await app.play();

    await expect
        .poll(async () => (await readProbe(page, pressedPlayAt)).filter(allPartsSound).length, {
            message: "frames with all four part tones",
        })
        .toBeGreaterThan(10);
    const playing = await readProbe(page, pressedPlayAt);
    const firstTogether = playing.find(allPartsSound)!;
    expect(firstTogether.time - pressedPlayAt, "ms from pressing play to all parts sounding").toBeLessThan(300);
    // Once all are in, they stay in together (apart from the frame where one part's sound starts or stops).
    const afterStart = playing.filter((f) => f.time > firstTogether.time + 100);
    const missing = afterStart.filter((f) => !allPartsSound(f));
    expect(missing.length, "frames after the start missing a part").toBeLessThanOrEqual(1);

    await app.pause();
    const pausedAt = await pageNow(page);
    await page.waitForTimeout(600);
    const afterPause = await readProbe(page, pausedAt + 200);
    expect(afterPause.length, "frames after pause").toBeGreaterThan(3);
    expect(afterPause.filter(anyPartSounds), "frames with a part sounding after pause").toEqual([]);
    expect(errors).toEqual([]);
});
