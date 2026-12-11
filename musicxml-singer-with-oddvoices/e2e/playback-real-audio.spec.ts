import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { firstSound, installOutputProbe, pageNow, readProbe } from "./helpers/output-probe";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-audio-pipeline, "Playback plays all parts" with real synthesis (full lane, Chromium; the output probe
// hears the Web Audio graph). Real voices are not single tones, so this checks that sound is output and when, and
// reads the shared position from the playback engine.

/** Louder than this (dBFS, 50 ms RMS) counts as sound; quieter than SILENT as silence. */
const SOUND = -50;
const SILENT = -60;

test("playback starts within 300 ms, pauses, stops at 0:00 and seeks @full", async ({ page }) => {
    const errors = collectPageErrors(page);
    await installOutputProbe(page, { frequencies: [] });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady(150_000);

    // Play: sound within 300 ms, and every part's position advances.
    const pressedPlayAt = await pageNow(page);
    await app.play();
    await expect.poll(async () => firstSound(await readProbe(page, pressedPlayAt), SOUND)).toBeDefined();
    const started = firstSound(await readProbe(page, pressedPlayAt), SOUND)!;
    expect(started.time - pressedPlayAt, "ms from pressing play to sound").toBeLessThan(300);
    await expect.poll(() => app.position()).toBeGreaterThan(0.5);

    // Pause: output stops and the position holds.
    await app.pause();
    const pausedAt = await pageNow(page);
    const heldAt = await app.position();
    await page.waitForTimeout(600);
    const afterPause = await readProbe(page, pausedAt + 200);
    expect(afterPause.length, "frames after pause").toBeGreaterThan(3);
    expect(Math.max(...afterPause.map((f) => f.rms)), "dBFS after pause").toBeLessThan(SILENT);
    expect(await app.position()).toBe(heldAt);

    // Stop: every part back to the start.
    await app.stop();
    await expect.poll(() => app.position()).toBe(0);

    // Seek, then play: sound again, from the new time.
    await app.seek(10);
    await expect.poll(() => app.position()).toBe(10);
    const resumedAt = await pageNow(page);
    await app.play();
    await expect.poll(async () => firstSound(await readProbe(page, resumedAt), SOUND)).toBeDefined();
    expect(
        firstSound(await readProbe(page, resumedAt), SOUND)!.time - resumedAt,
        "ms to sound after seek"
    ).toBeLessThan(300);
    await page.waitForTimeout(500);
    const position = await app.position();
    expect(position, "continues from 10 s").toBeGreaterThan(10.2);
    expect(position).toBeLessThan(12);
    await app.pause();
    expect(errors).toEqual([]);
});
