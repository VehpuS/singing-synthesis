import { expect, test } from "@playwright/test";

import { createToneWav } from "../src/oddvoices/fakeOddvoicesClient";
import { type ProbeFrame, firstSound, hasTone, installOutputProbe, pageNow, readProbe } from "./helpers/output-probe";

// Self-test of the output probe (e2e/helpers/output-probe.ts): a page plays a known tone through each path and
// the probe must hear that tone, and not the other one, soon after the click.

const MEDIA_TONE = 330;
const WEB_AUDIO_TONE = 440;
const ORIGIN = "http://probe.test";

const PAGE = `<!doctype html>
<title>Output probe self-test</title>
<button id="media">Play media</button>
<button id="webaudio">Play Web Audio</button>
<button id="pause">Pause</button>
<audio id="audio" src="/tone.wav" preload="auto"></audio>
<script>
  const audio = document.getElementById("audio");
  let context, gain;
  document.getElementById("media").onclick = () => audio.play();
  document.getElementById("webaudio").onclick = () => {
    context = new AudioContext();
    const oscillator = context.createOscillator();
    gain = context.createGain();
    oscillator.frequency.value = ${WEB_AUDIO_TONE};
    gain.gain.value = 0.3;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
  };
  document.getElementById("pause").onclick = () => { audio.pause(); gain?.disconnect(context.destination); };
</script>`;

/** "ms after t0: RMS/played/other dBFS" per frame, for failure messages. */
const describe = (frames: ProbeFrame[], t0: number, played: number, other: number) =>
    "frames " +
    frames
        .map(
            (f) =>
                `${Math.round(f.time - t0)}:${Math.round(f.rms)}/${Math.round(f.tones[played])}/${Math.round(f.tones[other])}`
        )
        .join(" ");

test.beforeEach(async ({ page }) => {
    await page.route(`${ORIGIN}/**`, (route) =>
        new URL(route.request().url()).pathname === "/tone.wav"
            ? route.fulfill({
                  contentType: "audio/wav",
                  body: Buffer.from(createToneWav(MEDIA_TONE, 5)),
              })
            : route.fulfill({ contentType: "text/html", body: PAGE })
    );
    await installOutputProbe(page, { frequencies: [MEDIA_TONE, WEB_AUDIO_TONE] });
    await page.goto(`${ORIGIN}/`);
});

for (const path of ["media", "webaudio"] as const) {
    const [played, other] = path === "media" ? [MEDIA_TONE, WEB_AUDIO_TONE] : [WEB_AUDIO_TONE, MEDIA_TONE];

    test(`hears a ${played} Hz tone played through ${path}`, async ({ page, browserName }) => {
        test.skip(path === "media" && browserName === "webkit", "WebKit has no captureStream() on media elements");

        const clickedAt = await pageNow(page);
        await page
            .getByRole("button", {
                name: path === "media" ? "Play media" : "Play Web Audio",
            })
            .click();

        await expect
            .poll(async () => (await readProbe(page, clickedAt)).filter((f) => hasTone(f, played)).length)
            .toBeGreaterThan(10);
        const frames = (await readProbe(page, clickedAt)).filter((f) => f.path === path);
        const sounding = frames.filter((f) => hasTone(f, played));

        expect(firstSound(frames)!.time - clickedAt, "ms from click to sound").toBeLessThan(300);
        // Level: amplitude 0.3, as the median (frames where the sound starts or stops are partly filled).
        const levels = sounding.map((f) => f.tones[played]).sort((a, b) => a - b);
        const median = levels[Math.floor(levels.length / 2)];
        expect(median).toBeCloseTo(20 * Math.log10(0.3 / Math.SQRT2), 0);
        // Absence, as scenarios judge it (hasTone, −40 dBFS), in steady frames. Steady frames read the other tone near
        // −68 dBFS. Edge frames (the first and last, and the media path's ramp-in over one or two frames) and frames
        // with a dropout spread energy up to about −34 dBFS. On CI runners Chromium's Web Audio output drops short
        // stretches: those frames read the played tone 2–4 dB below the median and the other tone at −34 to −38 dBFS
        // (PR 12, run 48769588901). So a steady frame is within 1 dB of the median level.
        const steady = sounding.slice(1, -1).filter((f) => Math.abs(f.tones[played] - median) < 1);
        expect(steady.length).toBeGreaterThan(sounding.length / 2);
        for (const frame of steady) {
            expect(
                hasTone(frame, other),
                `${other} Hz must be absent; ${describe(sounding, clickedAt, played, other)}`
            ).toBe(false);
        }

        await page.getByRole("button", { name: "Pause" }).click();
        const pausedAt = await pageNow(page);
        await page.waitForTimeout(500);
        const afterPause = (await readProbe(page, pausedAt + 200)).filter((f) => f.path === path);
        expect(afterPause.length, "frames after pause").toBeGreaterThan(3);
        expect(
            Math.max(...afterPause.map((f) => f.rms)),
            `dBFS after pause; frames (ms after pause: dBFS) ${afterPause.map((f) => `${Math.round(f.time - pausedAt)}: ${Math.round(f.rms)}`).join(", ")}`
        ).toBeLessThan(-60);
    });
}

test("does not hear a media player while it is muted or at volume 0", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", "WebKit has no captureStream() on media elements");
    const audio = page.locator("#audio");
    const clickedAt = await pageNow(page);
    await page.getByRole("button", { name: "Play media" }).click();
    await expect
        .poll(async () => (await readProbe(page, clickedAt)).filter((f) => hasTone(f, MEDIA_TONE)).length)
        .toBeGreaterThan(3);

    for (const silence of ["muted", "volume"] as const) {
        await audio.evaluate((element: HTMLAudioElement, how) => {
            if (how === "muted") element.muted = true;
            else element.volume = 0;
        }, silence);
        const silencedAt = await pageNow(page);
        await page.waitForTimeout(500);
        const frames = await readProbe(page, silencedAt + 150);
        expect(frames.length, `frames while ${silence}`).toBeGreaterThan(3);
        expect(
            frames.filter((f) => hasTone(f, MEDIA_TONE)),
            `heard while ${silence}`
        ).toEqual([]);

        await audio.evaluate((element: HTMLAudioElement) => {
            element.muted = false;
            element.volume = 1;
        });
        const restoredAt = await pageNow(page);
        await expect
            .poll(async () => (await readProbe(page, restoredAt)).filter((f) => hasTone(f, MEDIA_TONE)).length)
            .toBeGreaterThan(3);
    }
});
