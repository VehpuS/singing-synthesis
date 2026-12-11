import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Self-test of the page object against today's UI with fake synthesis. Product behavior is
// covered by the scenarios; this only proves each page-object method still finds its control.

const PARTS = ["Piano - chord level 1/3", "Piano - chord level 2/3", "Piano - chord level 3/3"];

test("page object drives every control in today's UI", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.chordExample);

    await app.expectPartNames(PARTS);
    await app.waitAllReady();
    expect(await app.isGenerating(PARTS[0])).toBe(false);

    await app.play();
    await expect.poll(() => app.isPlaying()).toBe(true);
    await expect.poll(() => app.position()).toBeGreaterThan(0.2);
    await app.pause();
    await expect.poll(() => app.isPlaying()).toBe(false);
    await app.seek(1);
    await expect.poll(() => app.position()).toBe(1);
    await expect(app.positionSlider).toHaveAttribute("aria-valuetext", /^0:01 of \d+:\d\d$/);
    await app.skipBack();
    await expect.poll(() => app.position()).toBe(0);
    await app.skipForward();
    const scoreLength = await app.duration(); // about 2 s: forward stops at the end
    await expect.poll(() => app.position()).toBe(Math.min(5, scoreLength));
    await app.stop();
    await expect.poll(() => app.position()).toBe(0);

    await app.solo(PARTS[0]);
    expect(await app.isPressed(PARTS[0], "Solo")).toBe(true);
    expect(await app.partGain(PARTS[1])).toBe(0);
    await app.mute(PARTS[0]);
    expect(await app.isPressed(PARTS[0], "Mute")).toBe(true);
    expect(await app.partGain(PARTS[0])).toBe(0);
    expect(await app.currentLyric(PARTS[0])).toBe(""); // stopped: no current lyric shown

    expect((await app.downloadAudio(PARTS[0])).suggestedFilename()).toBe("Piano_chord-level_1-3.wav");
    expect((await app.downloadJson(PARTS[0])).suggestedFilename()).toBe("Piano_chord-level_1-3.json");

    await app.editLyrics(PARTS[1], "la la la");
    await app.waitReady(PARTS[1]);
    expect(await app.lyrics(PARTS[1])).toBe("la la la");
});

test("page object changes a part's voice", async ({ page }, testInfo) => {
    // Known bug: at 390 px the voice select is half off-screen and the chip row covers it, so it
    // cannot be tapped. Follow-up in openspec/changes/responsive-layout-and-design-tokens/tasks.md.
    // When the layout is fixed this test passes and Playwright reports it: remove this line then. WebKit's tap still
    // reaches the select at 390 px (CI), so only Chromium is marked.
    test.fail(
        testInfo.project.name === "chromium-phone-portrait",
        "voice select unreachable at 390 px (layout follow-up)"
    );

    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.chordExample);
    await app.waitAllReady();

    await app.setVoice(PARTS[2], "quake");
    expect(await app.voice(PARTS[2])).toBe("quake");
    await app.waitReady(PARTS[2]);
});
