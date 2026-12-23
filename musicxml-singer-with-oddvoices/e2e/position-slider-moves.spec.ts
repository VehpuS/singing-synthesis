import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// multitrack-web-audio-playback F.7: on Moshe's iPhone the time moved while the score played, but the position
// slider's thumb stood still until Pause. Each frame's new value restarted MUI's short slide, which Safari never
// finished. So the thumb slides only while paused, and moves with the time while playing.

test("the position slider's thumb moves while the score plays, with no slide to restart", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    const before = await app.positionThumb();
    await app.play();
    await expect.poll(() => app.position(), { message: "playback position" }).toBeGreaterThan(1.5);
    const playing = await app.positionThumb();
    expect(playing.transition, "no transition on the thumb while playing").toMatch(/^(none|.*\b0s(, 0s)*)$/);
    expect(playing.x, "thumb left of the rail start").toBeGreaterThan(before.x + 5);

    await app.pause();
    expect(errors).toEqual([]);
});
