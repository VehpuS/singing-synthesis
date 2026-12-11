import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { HOLD_SYNTHESIS } from "../src/oddvoices/fakeOddvoicesClient";
import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Task 6.1 (CLAUDE.md UI rules: WCAG 2.2 AA): axe finds no violations in the empty, generating, ready, playing and
// score-open states, in both colour schemes, at each reference viewport (one project per viewport).

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** axe's violations as "rule: target" lines, so a failure says what and where. */
const scan = async (page: Page) => {
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    return violations.flatMap((violation) =>
        violation.nodes.map((node) => `${violation.id} (${violation.impact}): ${node.target.join(" ")}`)
    );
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

        await app.openScore();
        expect(await scan(page), "score open").toEqual([]);
    });
}
