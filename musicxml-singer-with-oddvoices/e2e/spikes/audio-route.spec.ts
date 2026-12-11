import { expect, test } from "@playwright/test";

import { collectPageErrors } from "../helpers/page-errors";

// Throwaway checks for the real-device spike page (public/spikes/audio-route.html, multitrack-web-audio-playback
// task 1.1): it loads, and each route starts and stops in a desktop browser, so the phone test isn't spent on a
// broken page. What the routes do on a phone (silent switch, lock screen, latency) only a real device can show.

const SPIKE_PATH = "/spikes/audio-route.html";

test.describe("audio route spike page", () => {
    test("loads with both routes and no errors", async ({ page }) => {
        const errors = collectPageErrors(page);

        await page.goto(SPIKE_PATH);

        await expect(page).toHaveTitle("Audio route spike");
        await expect(page.getByRole("button", { name: "Direct", exact: true })).toBeEnabled();
        await expect(page.getByRole("button", { name: "Through audio element" })).toBeEnabled();
        await expect(page.getByRole("button", { name: "Stop" })).toBeDisabled();
        expect(errors).toEqual([]);
    });

    test("Direct plays to the speaker and stops", async ({ page }) => {
        const errors = collectPageErrors(page);
        await page.goto(SPIKE_PATH);

        await page.getByRole("button", { name: "Direct", exact: true }).click();

        await expect(page.locator("#s-route")).toHaveText("Direct");
        await expect(page.locator("#s-context")).toHaveText("running");
        await expect(page.locator("#s-element")).toHaveText("not used");
        await expect(page.locator("#log")).toContainText("started: Direct");

        await page.getByRole("button", { name: "Stop" }).click();

        await expect(page.locator("#s-route")).toHaveText("Stopped");
        await expect(page.getByRole("button", { name: "Stop" })).toBeDisabled();
        expect(errors).toEqual([]);
    });

    test("Through audio element plays through the element with lock-screen metadata and stops", async ({ page }) => {
        const errors = collectPageErrors(page);
        await page.goto(SPIKE_PATH);

        await page.getByRole("button", { name: "Through audio element" }).click();

        await expect(page.locator("#s-route")).toHaveText("Through audio element");
        await expect(page.locator("#s-context")).toHaveText("running");
        await expect(page.locator("#s-element")).toHaveText("playing");
        expect(await page.evaluate(() => navigator.mediaSession?.metadata?.title)).toBe("Audio route spike: 4 tones");

        await page.getByRole("button", { name: "Stop" }).click();

        await expect(page.locator("#s-route")).toHaveText("Stopped");
        expect(await page.evaluate(() => navigator.mediaSession?.metadata ?? null)).toBeNull();
        expect(errors).toEqual([]);
    });
});
