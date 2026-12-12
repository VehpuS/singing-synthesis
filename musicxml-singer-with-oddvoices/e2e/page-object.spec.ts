import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Self-test of the page object against today's UI with fake synthesis. Product behavior is
// covered by the scenarios; this only proves each page-object method still finds its control.

const PARTS = ["Piano, chord 1 of 3", "Piano, chord 2 of 3", "Piano, chord 3 of 3"];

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

    const details = await app.openConversionDetails(PARTS[0]);
    await expect(details.getByRole("button", { name: "Copy events" })).toBeVisible();
    await details.getByRole("button", { name: "Close" }).click();
    await expect(details).toBeHidden();

    await app.editLyrics(PARTS[1], "la la la");
    await app.waitReady(PARTS[1]);
    expect(await app.lyrics(PARTS[1])).toBe("la la la");
});

test("page object changes a part's voice", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.chordExample);
    await app.waitAllReady();

    await app.setVoice(PARTS[2], "quake");
    expect(await app.voice(PARTS[2])).toBe("quake");
    await app.waitReady(PARTS[2]);
});
