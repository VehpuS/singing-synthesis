import { expect, test } from "@playwright/test";

import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// multitrack-web-audio-playback F.8: About names the running build, and when a newer build is deployed, the page
// offers to reload once it comes back to the front (an app on an iPhone's Home Screen has no reload of its own).

test("a development build says so and never asks for a newer one", async ({ page }) => {
    const errors = collectPageErrors(page);
    const asked: string[] = [];
    page.on("request", (request) => {
        if (/version\.json/.test(request.url())) asked.push(request.url());
    });
    const app = new AppPage(page);
    await app.open();
    expect(await app.aboutBuild()).toBe("Development build");
    await app.comeToFront();
    await page.waitForTimeout(500);
    expect(asked).toEqual([]);
    await expect(app.newVersionNotice).toHaveCount(0);
    expect(errors).toEqual([]);
});

test("a production build names its commit, and offers Reload once a newer build is deployed @full", async ({
    page,
}) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    const served = (await (await page.request.get("version.json")).json()) as { commit: string; builtAt: string };
    expect(served.commit).toMatch(/^[0-9a-f]{7}$/);
    expect(await app.aboutBuild()).toMatch(new RegExp(`^Version ${served.commit}, built `));

    // The same build deployed: nothing to offer.
    await app.comeToFront();
    await page.waitForTimeout(500);
    await expect(app.newVersionNotice).toHaveCount(0);

    // A newer build deployed: the notice offers Reload.
    await page.route("**/version.json*", (route) =>
        route.fulfill({
            contentType: "application/json",
            body: JSON.stringify({ commit: "fffffff", builtAt: new Date(Date.now() + 60_000).toISOString() }),
        })
    );
    await page.keyboard.press("Escape");
    await app.comeToFront();
    await expect(app.newVersionNotice).toBeVisible();

    // Close keeps it closed for that build.
    await app.newVersionNotice.getByRole("button", { name: "Close" }).click();
    await expect(app.newVersionNotice).toHaveCount(0);
    await app.comeToFront();
    await page.waitForTimeout(500);
    await expect(app.newVersionNotice).toHaveCount(0);

    // Reload loads the page again (here, the same build once the stand-in is gone).
    await page.reload();
    await expect(page.getByRole("button", { name: "Upload MusicXML" }).first()).toBeVisible();
    await app.comeToFront();
    await expect(app.newVersionNotice).toBeVisible();
    await page.unroute("**/version.json*");
    const navigation = page.waitForEvent("framenavigated");
    await app.newVersionNotice.getByRole("button", { name: "Reload" }).click();
    await navigation;
    await app.comeToFront();
    await page.waitForTimeout(500);
    await expect(app.newVersionNotice).toHaveCount(0);
    expect(errors).toEqual([]);
});
