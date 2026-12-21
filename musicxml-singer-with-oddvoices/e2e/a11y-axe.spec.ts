import { expect, test, type Page } from "@playwright/test";

import { HOLD_SYNTHESIS } from "../src/oddvoices/fakeOddvoicesClient";
import { FIXTURES } from "./fixtures/index";
import { axeViolations } from "./helpers/axe";
import { AppPage } from "./pages/app";

// CLAUDE.md UI rules (WCAG 2.2 AA), responsive-layout-and-design-tokens 6.1 and accessible-part-mixer-controls 5.1
// (ui-accessibility spec): axe finds no violations in the empty, generating, ready, playing, voice-menu, part-menu, lyrics-dialog,
// details-dialog and score-open states, in both colour schemes, at each reference viewport (one project per viewport).
// The fast lane runs this file on every pull request.

// Wait for a dialog's or a menu's fade-in to end first: mid-fade text is partly transparent, and axe reports its contrast
// (seen in light mode on the menu and dialog states). Only those are waited for: the spinners and the playing position
// slider animate the whole time.
const scan = async (page: Page) => {
    await page.waitForFunction(() =>
        document.getAnimations().every((animation) => {
            const target = (animation.effect as KeyframeEffect | null)?.target;
            return animation.playState !== "running" || !target?.closest(".MuiModal-root");
        })
    );
    return axeViolations(page);
};

for (const scheme of ["light", "dark"] as const) {
    test(`no axe violations in any state (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        const app = new AppPage(page);
        await app.open();
        expect(await scan(page), "empty").toEqual([]);

        // Generating: hold the fake synthesizer's answers so every part stays mid-generation.
        await page.evaluate((key) => {
            const holder = globalThis as unknown as Record<string, unknown>;
            holder[key] = new Promise<void>((resolve) => (holder[`${key}Release`] = resolve));
        }, HOLD_SYNTHESIS);
        await app.upload(FIXTURES.satbShort);
        await expect(page.getByRole("status").filter({ hasText: "Generating audio" })).toBeVisible();
        expect(await scan(page), "generating").toEqual([]);
        await page.evaluate((key) => {
            const holder = globalThis as unknown as Record<string, () => void>;
            holder[`${key}Release`]();
        }, HOLD_SYNTHESIS);

        await app.waitAllReady();
        expect(await scan(page), "ready").toEqual([]);

        await app.play();
        await expect.poll(() => app.isPlaying()).toBe(true);
        expect(await scan(page), "playing").toEqual([]);
        await app.pause();

        // The Voice menu, grouped by engine (sinsy-wasm-engine 5.1).
        await app.part("Alto").getByRole("combobox", { name: "Voice for Alto" }).click();
        await expect(page.getByRole("listbox")).toBeVisible();
        expect(await scan(page), "voice menu").toEqual([]);
        await page.keyboard.press("Escape");
        await expect(page.getByRole("listbox")).toBeHidden();

        await app.openPartMenu("Alto");
        expect(await scan(page), "part menu").toEqual([]);
        await page.keyboard.press("Escape");

        const lyrics = await app.openLyricsEditor("Alto");
        await lyrics.fill("la la la");
        expect(await scan(page), "lyrics dialog").toEqual([]);
        await page.keyboard.press("Escape");
        await expect(lyrics).toBeHidden();

        const details = await app.openConversionDetails("Alto");
        expect(await scan(page), "details dialog").toEqual([]);
        await details.getByRole("button", { name: "Close" }).click();
        await expect(details).toBeHidden();

        // The Help guide (user-guide 1.2), full screen on phones.
        await page.getByRole("button", { name: "Help", exact: true }).click();
        const help = page.getByRole("dialog", { name: "Help" });
        await expect(help).toBeVisible();
        expect(await scan(page), "help").toEqual([]);
        await page.keyboard.press("Escape");
        await expect(help).toBeHidden();

        await app.openScore();
        expect(await scan(page), "score open").toEqual([]);
    });
}
