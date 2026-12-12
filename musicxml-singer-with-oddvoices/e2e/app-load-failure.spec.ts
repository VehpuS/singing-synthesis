import { expect, test } from "@playwright/test";

import { FAIL_INIT } from "../src/oddvoices/fakeOddvoicesClient";
import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// responsive-layout-and-design-tokens F.3 (spec: app-status): when the singer fails to load, the status area says so
// with an error and a Retry, instead of "Loading the singer…" forever; Retry loads it again.

test("a singer that fails to load is reported with a Retry that loads it again", async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.addInitScript((key) => ((globalThis as Record<string, unknown>)[key] = true), FAIL_INIT);
    await page.goto("./");

    const alert = page.getByRole("alert").filter({ hasText: "Couldn't load the singer" });
    await expect(alert).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "The singer didn't load" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Upload MusicXML" }).first()).toBeDisabled();

    await page.evaluate((key) => delete (globalThis as Record<string, unknown>)[key], FAIL_INIT);
    await alert.getByRole("button", { name: "Retry" }).click();
    await expect(alert).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Ready to sing" })).toBeVisible();

    // The app works after the retry (no reload: that would run the init script again).
    await expect(page.getByRole("button", { name: "Upload MusicXML" }).first()).toBeEnabled();
    const app = new AppPage(page);
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();
    expect(errors.filter((error) => !error.includes("Failed to initialize OddVoices"))).toEqual([]);
});
