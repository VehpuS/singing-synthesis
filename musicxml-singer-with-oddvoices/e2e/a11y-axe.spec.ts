import { expect, test, type Page } from "@playwright/test";

import { HOLD_SYNTHESIS } from "../src/oddvoices/fakeOddvoicesClient";
import { FIXTURES } from "./fixtures/index";
import { axeViolations } from "./helpers/axe";
import { AppPage } from "./pages/app";

// Task 6.1 (CLAUDE.md UI rules: WCAG 2.2 AA): axe finds no violations in the empty, generating, ready, playing and
// score-open states, in both colour schemes, at each reference viewport (one project per viewport).

const scan = (page: Page) => axeViolations(page);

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

        await app.openScore();
        expect(await scan(page), "score open").toEqual([]);
    });
}
