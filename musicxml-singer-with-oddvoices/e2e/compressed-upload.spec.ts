import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { containerXml, makeZip } from "../src/scoreFiles/testZip";
import { FIXTURES } from "./fixtures/index";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-files, "The app opens compressed .mxl scores" and "A compressed file that can't be opened says why"
// (open-compressed-mxl task 2.3). The .mxl files are made in the test from the satb-short fixture, so they can't drift
// from it. Runs at every viewport and in both browsers.

const project = (name: string) => name.replace(/^(chromium|webkit)-/, "");

const satbShortMxl = async () =>
    makeZip([
        { name: "mimetype", data: "application/vnd.recordare.musicxml", method: 0 },
        {
            name: "META-INF/container.xml",
            data: containerXml({ path: "satb-short.musicxml", mediaType: "application/vnd.recordare.musicxml+xml" }),
        },
        { name: "satb-short.musicxml", data: await readFile(FIXTURES.satbShort, "utf8") },
    ]);

test("an uploaded .mxl file opens with the same parts as its .musicxml", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();

    await app.uploadBytes("satb-short.mxl", await satbShortMxl());

    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await app.waitAllReady();
    expect(errors).toEqual([]);
});

test("a damaged .mxl file says so, and the current score stays", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    const zip = await satbShortMxl();
    await app.uploadBytes("Ave.mxl", zip.subarray(0, Math.floor(zip.length / 2)));

    await expect(page.getByRole("alert")).toHaveText(
        "“Ave.mxl” looks like a compressed MusicXML file, but it's damaged. Download it again, or export it as uncompressed MusicXML (.musicxml)."
    );
    await expect(app.loadingRegion).toHaveCount(0);
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    expect(errors).toEqual([]);
});

test("desktop: an .mxl file dropped on the page opens like an upload", async ({ page }, testInfo) => {
    test.skip(project(testInfo.project.name) !== "desktop", "drag and drop is a desktop feature");
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();

    const bytes = Array.from(await satbShortMxl());
    const transfer = await page.evaluateHandle((content) => {
        const data = new DataTransfer();
        data.items.add(new File([new Uint8Array(content)], "satb-short.mxl"));
        return data;
    }, bytes);
    const target = page.getByRole("banner");
    await target.dispatchEvent("dragenter", { dataTransfer: transfer });
    await target.dispatchEvent("dragover", { dataTransfer: transfer });
    await target.dispatchEvent("drop", { dataTransfer: transfer });

    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    await app.waitAllReady();
    expect(errors).toEqual([]);
});
