import { expect, test } from "@playwright/test";

import { fakeToneForPart } from "../src/oddvoices/fakeOddvoicesClient";
import { FIXTURES, SATB_SHORT_PINNED } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { type ProbeFrame, hasTone, installOutputProbe, pageNow, readProbe } from "./helpers/output-probe";
import { AppPage } from "./pages/app";

// Spec: multitrack-playback, "Solo one part" and "Mute while soloing": the effective gains (diagnostics) and what is
// heard (output probe) follow solo and mute without restarting playback.

const PARTS = SATB_SHORT_PINNED.map(({ splitParams, output }) => ({
    name: splitParams.partName,
    frequency: fakeToneForPart(output).frequency,
}));
const tone = (name: string) => PARTS.find((part) => part.name === name)!.frequency;
const othersThan = (name: string) => PARTS.filter((part) => part.name !== name).map((part) => part.frequency);

/** Frames after `since` (plus the gain ramp) in which `audible` sounds and none of `silent` does. */
async function framesWithOnly(
    page: import("@playwright/test").Page,
    since: number,
    audible: number[],
    silent: number[]
) {
    const frames = await readProbe(page, since + 150);
    const matches = (frame: ProbeFrame) =>
        audible.every((f) => hasTone(frame, f)) && silent.every((f) => !hasTone(frame, f));
    return { total: frames.length, matching: frames.filter(matches).length };
}

test("solo plays only the soloed part, and mute silences it, without restarting", async ({ page }) => {
    const errors = collectPageErrors(page);
    await installOutputProbe(page, { frequencies: PARTS.map((part) => part.frequency) });
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    await app.play();
    await expect.poll(() => app.position()).toBeGreaterThan(0.3);
    const [started] = await app.partStarts();

    // Solo Alto: only Alto is heard. (Alto rests at 6–8 s; this all happens before 5 s.)
    await app.solo("Alto");
    const soloedAt = await pageNow(page);
    expect(await app.isPressed("Alto", "Solo")).toBe(true);
    for (const part of PARTS) expect(await app.partGain(part.name), part.name).toBe(part.name === "Alto" ? 1 : 0);
    await expect
        .poll(async () => (await framesWithOnly(page, soloedAt, [tone("Alto")], othersThan("Alto"))).matching, {
            message: "frames with Alto alone",
        })
        .toBeGreaterThan(5);

    // Mute Alto while it is the only soloed part: nothing is heard.
    await app.mute("Alto");
    const mutedAt = await pageNow(page);
    expect(await app.partGain("Alto")).toBe(0);
    await page.waitForTimeout(500);
    const silent = await framesWithOnly(
        page,
        mutedAt,
        [],
        PARTS.map((part) => part.frequency)
    );
    expect(silent.total).toBeGreaterThan(3);
    expect(silent.matching, "frames with no part tone").toBe(silent.total);

    // Playback never restarted: the parts' start is the same as before.
    expect(await app.isPlaying()).toBe(true);
    expect((await app.partStarts())[0]).toEqual(started);
    await app.pause();
    expect(errors).toEqual([]);
});
