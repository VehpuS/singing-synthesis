import { expect, test } from "@playwright/test";

import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// language-demo-samples F.2: in an app added to an iPhone's Home Screen there is no reload, so "Choose another score" below the
// parts is the way back to the samples. It also drops a ?sample= link's sample, so a reload doesn't bring it back.

test("Choose another score goes back to the start, where another sample can be loaded", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await page.goto("./?sample=satb-short");
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    await app.waitAllReady();

    await app.closeScore();
    await expect(page.locator('section[id^="part-"]')).toHaveCount(0);
    expect(new URL(page.url()).searchParams.has("sample")).toBe(false);

    await page.getByRole("button", { name: "Try a language demo" }).click();
    await page.getByRole("menu", { name: "Language demos" }).getByRole("menuitem", { name: /^Hebrew/ }).click();
    await app.expectPartNames(["Melody"]);
    await app.waitAllReady();
    expect(errors).toEqual([]);
});
