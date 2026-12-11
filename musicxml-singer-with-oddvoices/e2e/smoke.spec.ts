import { expect, test } from "@playwright/test";

// Proves the harness works on every project: the app loads with fake synthesis and offers upload.
test("the app loads and offers to upload a score", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));

    await page.goto("/");

    await expect(page).toHaveTitle("MusicXML Singer with Odd Voices (Browser tests)");
    await expect(page.getByText("Upload file")).toBeVisible();
    expect(errors).toEqual([]);
});
