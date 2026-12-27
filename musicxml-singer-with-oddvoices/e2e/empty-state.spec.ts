import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: app-layout, "Empty state leads to upload" (task 5.2): one primary "Upload MusicXML", a line on what MusicXML
// is, a sample score to try, language demos (language-demo-samples), and on desktop a file dropped anywhere on the page
// loads like an upload.

const project = (name: string) => name.replace(/^(chromium|webkit)-/, "");

test("first visit: Upload MusicXML is the most prominent control, with a line on MusicXML", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    const primary = page.getByRole("button", { name: "Upload MusicXML", exact: true });
    await expect(primary).toBeVisible();
    await expect(page.getByText(/MusicXML is the score format/)).toBeVisible();
    // In every layout: the drop hint, which also names the formats, shows on desktop only (import-utau-projects 4.1).
    await expect(page.getByText(/Songs from UTAU and OpenUtau \(\.ust, \.ustx\) open too\./)).toBeVisible();

    // The only filled (accent) button, and no other action is larger (disclosure rows such as the About accordion's
    // full-width header are not actions).
    const buttons = await page.getByRole("button").evaluateAll((elements) =>
        elements
            .filter((element) => element.getBoundingClientRect().width > 0 && !element.hasAttribute("aria-expanded"))
            .map((element) => {
                const box = element.getBoundingClientRect();
                const filled = getComputedStyle(element).backgroundColor;
                return {
                    name: element.getAttribute("aria-label") ?? element.textContent?.trim() ?? "",
                    area: box.width * box.height,
                    filled: !/rgba\(0, 0, 0, 0\)|transparent/.test(filled),
                };
            })
    );
    const upload = buttons.find((button) => button.name === "Upload MusicXML")!;
    expect(buttons.filter((button) => button.filled).map((button) => button.name)).toEqual(["Upload MusicXML"]);
    for (const other of buttons) expect(upload.area, `larger than "${other.name}"`).toBeGreaterThanOrEqual(other.area);
    expect(errors).toEqual([]);
});

test("Try a sample score loads a four-part choir score", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await page.getByRole("button", { name: "Try a sample score" }).click();
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    await app.waitAllReady();
    await expect(page.getByRole("region", { name: "Hear every part of your choir score" })).toHaveCount(0);
    expect(errors).toEqual([]);
});

// Spec: language-demo-samples, "Language demos in the empty state" (task 2.3), and keep-voice-every-language: the part
// keeps the default voice, which pronounces the Hebrew through the fast lane's fake Sinsy.
test("Try a language demo loads a Hebrew melody on the default voice", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    const button = page.getByRole("button", { name: "Try a language demo" });
    await button.click();
    const menu = page.getByRole("menu", { name: "Language demos" });
    await expect(menu.getByRole("menuitem")).toHaveText([
        /^German/,
        /^Hebrew/,
        /^Japanese/,
        /^Mandarin Chinese/,
        /^Russian/,
        /^Spanish/,
    ]);
    await menu.getByRole("menuitem", { name: /^Hebrew/ }).click();
    await app.expectPartNames(["Melody"]);
    await expect.poll(() => app.voice("Melody")).toBe("air");
    await expect(page.getByText(/The lyrics are sung in/)).toContainText("Hebrew");
    await app.waitAllReady();
    expect((await app.lyrics("Melody")).split(" ")[0]).toBe("בּוֹ");
    await expect(page.getByRole("region", { name: "Hear every part of your choir score" })).toHaveCount(0);
    expect(errors).toEqual([]);
});

// Spec: agent-access follow-up A.15: a link names a sample, and the page opens with it loaded.
test("a link with ?sample= opens the page with that sample loaded", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await page.goto("./?sample=language-he");
    await app.expectPartNames(["Melody"]);
    await expect.poll(() => app.voice("Melody")).toBe("air");
    await app.waitAllReady();
    expect(errors).toEqual([]);
});

test("a link with a sample the app doesn't have says so", async ({ page }) => {
    await page.goto("./?sample=martian");
    await expect(page.getByText('This link asks for a sample called "martian"')).toBeVisible();
});

test("desktop: a MusicXML file dropped anywhere on the page loads like an upload", async ({ page }, testInfo) => {
    test.skip(project(testInfo.project.name) !== "desktop", "drag and drop is a desktop feature");
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await expect(
        page.getByText("or drop a file (.musicxml, .mxl, .ust or .ustx) anywhere on this window")
    ).toBeVisible();

    const text = await readFile(FIXTURES.twoVoices, "utf8");
    const transfer = await page.evaluateHandle((content) => {
        const data = new DataTransfer();
        data.items.add(new File([content], "two-voices.musicxml", { type: "application/xml" }));
        return data;
    }, text);
    const target = page.getByRole("banner"); // anywhere, not only the empty state's box
    await target.dispatchEvent("dragenter", { dataTransfer: transfer });
    await expect(page.getByText("Drop the file to load it")).toBeVisible();
    await target.dispatchEvent("dragover", { dataTransfer: transfer });
    await target.dispatchEvent("drop", { dataTransfer: transfer });

    await expect(page.getByText("Drop the file to load it")).toHaveCount(0);
    await app.expectPartNames(["Women, voice 1", "Women, voice 2"]);
    await app.waitAllReady();
    expect(errors).toEqual([]);
});
