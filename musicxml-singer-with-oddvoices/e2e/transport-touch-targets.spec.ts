import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { AppPage } from "./pages/app";

// Spec: playback-transport, "Touch-friendly controls": every transport control, the slider thumb's hit area and each
// part's Mute and Solo are at least 44 × 44 CSS px, on every project (phone portrait and landscape, desktop).

const MIN = 44;

test("transport controls and Mute / Solo are at least 44 × 44 px", async ({ page }) => {
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    const transport = page.getByRole("group", { name: "Playback" });
    const controls = [
        ...(await transport.getByRole("button").all()),
        ...(await app
            .part("Soprano")
            .getByRole("button", { name: /^(Mute|Solo) Soprano$/ })
            .all()),
    ];
    expect(controls.length).toBe(6);
    for (const control of controls) {
        const box = (await control.boundingBox())!;
        const name = (await control.getAttribute("aria-label")) ?? (await control.innerText());
        expect.soft(box.width, `${name} width`).toBeGreaterThanOrEqual(MIN);
        expect.soft(box.height, `${name} height`).toBeGreaterThanOrEqual(MIN);
    }

    // The thumb's hit area is its ::after (MUI), sized in the transport bar.
    const thumbHitArea = await transport.locator(".MuiSlider-thumb").evaluate((thumb) => {
        const after = getComputedStyle(thumb, "::after");
        return { width: parseFloat(after.width), height: parseFloat(after.height) };
    });
    expect(thumbHitArea.width).toBeGreaterThanOrEqual(MIN);
    expect(thumbHitArea.height).toBeGreaterThanOrEqual(MIN);
});
