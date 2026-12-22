import { expect, test } from "@playwright/test";

import { HOLD_INIT } from "../src/oddvoices/fakeOddvoicesClient";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// score-loading-skeleton F.3: a sample chosen before the singer had loaded ended in an error that Retry couldn't
// clear. Now the score loads at once, its parts wait for the singer as skeletons, and they are sung once it is ready.

test("a sample chosen while the singer loads is sung once the singer is ready", async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.addInitScript((key) => {
        const globals = globalThis as Record<string, unknown>;
        globals[key] = new Promise<void>((resolve) => (globals.__releaseFakeInit = resolve));
    }, HOLD_INIT);
    await page.goto("./");
    await expect(page.getByRole("status").filter({ hasText: "Loading the singer" })).toBeVisible();

    await page.getByRole("button", { name: "Try a sample score" }).click();
    const app = new AppPage(page);
    await expect(app.loadingRegion).toHaveCount(1);
    await expect(page.getByRole("status").filter({ hasText: "Loading the singer" })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);

    await page.evaluate(() => (globalThis as unknown as { __releaseFakeInit: () => void }).__releaseFakeInit());
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    await app.waitAllReady();
    await expect(app.loadingRegion).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: "4 parts ready" })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(errors).toEqual([]);
});
