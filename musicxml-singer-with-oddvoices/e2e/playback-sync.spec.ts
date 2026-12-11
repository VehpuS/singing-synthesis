import { expect, test } from "@playwright/test";

import { fakeToneForPart } from "../src/oddvoices/fakeOddvoicesClient";
import { FIXTURES, SATB_SHORT_PINNED } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { type ProbeFrame, hasTone, installOutputProbe, pageNow, readProbe } from "./helpers/output-probe";
import { AppPage } from "./pages/app";

// Spec: multitrack-playback, "All parts start together" and "Seeking keeps parts together". The engine's diagnostics
// show where each part started; the output probe's Web Audio path shows that all part tones are heard together.

const FREQUENCIES = SATB_SHORT_PINNED.map(({ output }) => fakeToneForPart(output).frequency);
const allPartsSound = (frame: ProbeFrame) => FREQUENCIES.every((f) => hasTone(frame, f));

/** All parts started at one context time, from one score time. */
async function expectOneStart(app: AppPage, scoreTime: number) {
    await expect.poll(async () => (await app.partStarts()).length).toBe(FREQUENCIES.length);
    const starts = await app.partStarts();
    const [first] = starts;
    for (const start of starts) {
        expect(start.contextTime, `part ${start.part + 1} start time`).toBeCloseTo(first.contextTime, 6);
        expect(start.scoreTime, `part ${start.part + 1} score time`).toBeCloseTo(scoreTime, 2);
    }
}

test("every part starts at the same instant after play and after a seek", async ({ page }) => {
    const errors = collectPageErrors(page);
    await installOutputProbe(page, { frequencies: FREQUENCIES });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    const pressedPlayAt = await pageNow(page);
    await app.play();
    await expectOneStart(app, 0);
    await expect
        .poll(async () => (await readProbe(page, pressedPlayAt)).filter(allPartsSound).length, {
            message: "frames with all four part tones after play",
        })
        .toBeGreaterThan(5);

    // Seek while playing: the keyboard seek ends at 3 s, and every part restarts there together.
    await app.seek(3);
    const seekedAt = await pageNow(page);
    await expectOneStart(app, 3);
    await expect
        .poll(async () => (await readProbe(page, seekedAt)).filter(allPartsSound).length, {
            message: "frames with all four part tones after the seek",
        })
        .toBeGreaterThan(5);
    expect(await app.position()).toBeGreaterThan(3);

    await app.pause();
    expect(errors).toEqual([]);
});
