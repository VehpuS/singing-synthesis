import { expect, test } from "@playwright/test";

import { collectPageErrors } from "./helpers/page-errors";

// Proves the harness works on every project: the app loads with fake synthesis and offers upload.
test("the app loads and offers to upload a score", async ({ page }) => {
    const errors = collectPageErrors(page);

    await page.goto("/");

    await expect(page).toHaveTitle("MusicXML Singer with Odd Voices (Browser tests)");
    await expect(page.getByRole("button", { name: "Upload MusicXML", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
});
