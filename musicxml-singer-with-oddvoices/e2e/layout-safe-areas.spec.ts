import { expect, test } from "@playwright/test";

import { colors } from "../src/theme/tokens";
import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: responsive-layout, viewport and safe areas (task 2.3). index.html sets viewport-fit=cover, so the page
// reaches under a phone's notch and home indicator; the app must keep its controls out of those areas.

const rgb = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return `rgb(${r}, ${g}, ${b})`;
};

/** Safe-area insets of a notched phone in each reference viewport (iPhone 15 values), in CSS px. */
const INSETS = {
    "phone-portrait": { top: 47, right: 0, bottom: 34, left: 0 },
    "phone-landscape": { top: 0, right: 47, bottom: 21, left: 47 },
} as const;

for (const scheme of ["light", "dark"] as const) {
    test(`the page frame uses the ${scheme} tokens before and around the app`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        const app = new AppPage(page);
        await app.open();
        const frame = await app.frame();
        expect(frame.htmlBackground).toBe(rgb(colors[scheme].bg));
        expect(frame.bodyBackground).toBe(rgb(colors[scheme].bg));
        expect(frame.themeColor).toBe(colors[scheme].surface);
        expect(frame.title).not.toContain("%");
        expect(frame.title).toMatch(/MusicXML Singer/);
    });
}

test("controls stay out of a notched phone's safe areas, at the top and after scrolling", async ({
    page,
    browserName,
}, testInfo) => {
    const viewport = testInfo.project.name.replace(/^(chromium|webkit)-/, "") as keyof typeof INSETS;
    const insets = INSETS[viewport];
    test.skip(!insets, "desktop has no safe-area insets");
    // Only Chromium can emulate safe-area insets (DevTools protocol); WebKit reports zero insets in emulation.
    test.skip(browserName !== "chromium", "safe-area emulation needs Chromium's DevTools protocol");

    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets });
    const app = new AppPage(page);
    // Scrolling content may pass under the insets, as in any app; what must not happen is content that starts under
    // the notch, ends under the home indicator, or a pinned bar that sits under either.
    const startsClear = () => app.controlsInEdges({ ...insets, bottom: 0 });
    const endsClear = () => app.controlsInEdges({ ...insets, top: 0 });
    const pinnedClear = () => app.controlsInEdges(insets, { pinnedOnly: true });

    await app.open();
    expect(await startsClear(), "empty page: controls under the top or side insets").toEqual([]);

    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    expect(await startsClear(), "top of the page: controls under the top or side insets").toEqual([]);
    expect(await pinnedClear(), "top of the page: pinned controls under an inset").toEqual([]);

    await app.scrollToEnd();
    expect(await endsClear(), "end of the page: controls under the bottom or side insets").toEqual([]);
    expect(await pinnedClear(), "after scrolling: pinned controls under an inset").toEqual([]);
});
