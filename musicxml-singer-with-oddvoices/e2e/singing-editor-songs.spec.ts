import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { FIXTURES } from "./fixtures/index";
import { checkPartAudio, parseWav } from "./helpers/audio-analysis";
import { axeViolations } from "./helpers/axe";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-files, "The app opens UTAU and OpenUtau songs" and "The app says what an import leaves out or why it
// fails" (import-utau-projects 3.3). Fast lane at every viewport and in both browsers; the last test sings for real.

const project = (name: string) => name.replace(/^(chromium|webkit)-/, "");
const LEFT_OUT = "Opened with its notes and words. Not used here: pitch bends, vibrato, expressions and audio tracks.";

test("an OpenUtau project opens as parts, with a line on what was left out", async ({ page }, testInfo) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.openUtauProject);

    await app.expectPartNames(["Lead", "Harmony"]);
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(await app.lyrics("Lead")).toBe("night train car ry me home");
    expect(await app.duration()).toBeCloseTo(4, 0);

    // The whole line, wrapped and not cut short, above the parts and no wider than they are.
    await expect(app.importNote).toHaveText(LEFT_OUT);
    const note = (await app.importNote.boundingBox())!;
    const card = (await app.part("Lead").boundingBox())!;
    expect(note.y + note.height).toBeLessThanOrEqual(card.y);
    expect(note.x).toBeGreaterThanOrEqual(card.x - 1);
    expect(note.x + note.width).toBeLessThanOrEqual(card.x + card.width + 1);
    expect(await app.importNote.locator("p").evaluate((p) => p.scrollWidth <= p.clientWidth)).toBe(true);
    await app.waitAllReady();
    expect(await axeViolations(page)).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`left-out-${testInfo.project.name}.png`) });

    // Another score has nothing left out.
    await app.upload(FIXTURES.satbShort);
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    await expect(app.importNote).toHaveCount(0);
    expect(errors).toEqual([]);
});

test("a UTAU song in Shift-JIS opens with its kana, in Japanese", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.utauSong);

    await app.expectPartNames(["桜"]);
    await expect(page.getByText("The lyrics are sung in")).toContainText("Japanese");
    await expect(app.importNote).toHaveCount(0);
    await app.waitAllReady();
    expect(errors).toEqual([]);
});

test("a damaged project says so, and the open score stays", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.satbShort);
    await app.waitAllReady();

    const text = await readFile(FIXTURES.openUtauProject, "utf8");
    await app.uploadBytes("Night train.ustx", Buffer.from(text.replace("tracks:", "tracks: ["), "utf8"));

    await expect(page.getByRole("alert")).toHaveText(
        "“Night train.ustx” looks like an OpenUtau project, but it's damaged. Save it again in OpenUtau."
    );
    await expect(app.loadingRegion).toHaveCount(0);
    await app.expectPartNames(["Soprano", "Alto", "Tenor", "Bass"]);
    expect(errors).toEqual([]);
});

test("desktop: a project dropped on the page opens like an upload", async ({ page }, testInfo) => {
    test.skip(project(testInfo.project.name) !== "desktop", "drag and drop is a desktop feature");
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();

    const transfer = await page.evaluateHandle(
        (content) => {
            const data = new DataTransfer();
            data.items.add(new File([content], "Night train.ustx"));
            return data;
        },
        await readFile(FIXTURES.openUtauProject, "utf8")
    );
    const target = page.getByRole("banner");
    await target.dispatchEvent("dragenter", { dataTransfer: transfer });
    await expect(page.getByText("Drop the file to load it")).toBeVisible();
    await target.dispatchEvent("dragover", { dataTransfer: transfer });
    await target.dispatchEvent("drop", { dataTransfer: transfer });

    await app.expectPartNames(["Lead", "Harmony"]);
    await app.waitAllReady();
    expect(errors).toEqual([]);
});

test("a project is sung on air and on Sinsy as its notes say @full", async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.openUtauProject);
    await app.expectPartNames(["Lead", "Harmony"]);
    await app.waitAllReady(150_000);
    const problems = async (part: string) => {
        const wav = parseWav(await readFile((await (await app.downloadAudio(part)).path())!));
        return checkPartAudio(wav, JSON.parse(await readFile((await (await app.downloadJson(part)).path())!, "utf8")));
    };
    expect(await problems("Lead"), "the lead on air").toEqual([]);

    const onAir = await app.playedAudioSha256("Harmony");
    await app.setVoice("Harmony", "sinsy");
    await expect.poll(() => app.playedAudioSha256("Harmony"), { timeout: 120_000 }).not.toBe(onAir);
    await app.waitReady("Harmony");
    // Length, loudness and pitch. Sinsy closes a "t" with complete silence, which the check for dropouts would report.
    const onSinsy = (await problems("Harmony")).filter((problem) => !problem.includes(" drops to "));
    expect(onSinsy, "the harmony on Sinsy").toEqual([]);
    expect(errors).toEqual([]);
});
