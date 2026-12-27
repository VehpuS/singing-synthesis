import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { containerXml, makeZip } from "../src/scoreFiles/testZip";
import { FIXTURES } from "./fixtures/index";
import { checkPartAudio, parseWav } from "./helpers/audio-analysis";
import { axeViolations } from "./helpers/axe";
import { collectPageErrors } from "./helpers/page-errors";
import { AppPage } from "./pages/app";

// Spec: score-files, "The app opens MuseScore scores" and "The app never shows a wrong or an empty MuseScore score"
// (open-musescore-files 2.3). The .mscz files are made in the test, as MuseScore packs them. Fast lane at every
// viewport and in both browsers; the last test sings for real.

const project = (name: string) => name.replace(/^(chromium|webkit)-/, "");
const PARTS = ["Soprano", "Alto", "Tenor", "Bass"];

const mscz = async (text?: string) =>
    makeZip([
        { name: "score_style.mss", data: '<?xml version="1.0"?><museScore version="4.60"><Style/></museScore>' },
        { name: "Evening song.mscx", data: text ?? (await readFile(FIXTURES.museScore, "utf8")) },
        { name: "Excerpts/0_Alto/0_Alto.mscx", data: '<museScore version="4.60"><Score/></museScore>' },
        { name: "META-INF/container.xml", data: containerXml({ path: "Evening song.mscx" }) },
    ]);

test("a MuseScore score opens with its parts and words, compressed or not", async ({ page }, testInfo) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();

    await app.uploadBytes("Evening song.mscz", await mscz());
    await app.expectPartNames(PARTS);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(app.importNote).toHaveCount(0);
    expect(await app.lyrics("Soprano")).toBe("Eve ning falls on all the hills");
    expect(await app.duration()).toBeCloseTo(6, 0);
    await app.waitAllReady();
    expect(await axeViolations(page)).toEqual([]);
    // The score view draws it, with its hidden tempo mark left out.
    await app.openScore();
    await expect(app.scorePane()).toContainText("Evening song");
    await expect(app.scorePane()).not.toContainText("slower");
    await page.screenshot({ path: testInfo.outputPath(`musescore-${testInfo.project.name}.png`) });
    if (project(testInfo.project.name) === "phone-portrait") await page.keyboard.press("Escape");

    await app.upload(FIXTURES.satbShort);
    await expect.poll(() => app.lyrics("Soprano")).not.toContain("hills");
    await app.upload(FIXTURES.museScore);
    await expect.poll(() => app.lyrics("Soprano")).toBe("Eve ning falls on all the hills");
    await app.expectPartNames(PARTS);
    expect(errors).toEqual([]);
});

test("a MuseScore score that can't be opened says what to do, and the open score stays", async ({ page }) => {
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.upload(FIXTURES.twoVerses);
    await app.waitAllReady();
    const words = await readFile(FIXTURES.museScore, "utf8");

    const refused: Array<[string, Uint8Array, string]> = [
        [
            "Evening song.mscz",
            (await mscz()).subarray(0, 300),
            "“Evening song.mscz” looks like a MuseScore score, but it's damaged. Save it again in MuseScore.",
        ],
        [
            "Old song.mscz",
            await mscz(words.replace('version="4.60"', 'version="2.06"')),
            "“Old song.mscz” was saved by an old version of MuseScore. Open it in MuseScore 3 or 4, save it again, and upload that file.",
        ],
        [
            "Odd song.mscz",
            await mscz(words.replace("<durationType>half<", "<durationType>quarter<")),
            "“Odd song.mscz” has something this app can't read yet. In MuseScore, export it as MusicXML (File → Export) and upload that file.",
        ],
    ];
    for (const [name, bytes, message] of refused) {
        await app.uploadBytes(name, bytes);
        await expect(page.getByRole("alert")).toHaveText(message);
        await expect(app.loadingRegion).toHaveCount(0);
        await app.expectPartNames(["Voice"]);
    }
    expect(errors).toEqual([]);
});

test("desktop: a MuseScore score dropped on the page opens like an upload", async ({ page }, testInfo) => {
    test.skip(project(testInfo.project.name) !== "desktop", "drag and drop is a desktop feature");
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();

    const transfer = await page.evaluateHandle(
        (bytes) => {
            const data = new DataTransfer();
            data.items.add(new File([new Uint8Array(bytes)], "Evening song.mscz"));
            return data;
        },
        Array.from(await mscz())
    );
    const target = page.getByRole("banner");
    await target.dispatchEvent("dragenter", { dataTransfer: transfer });
    await target.dispatchEvent("dragover", { dataTransfer: transfer });
    await target.dispatchEvent("drop", { dataTransfer: transfer });

    await app.expectPartNames(PARTS);
    await app.waitAllReady();
    expect(errors).toEqual([]);
});

test("a MuseScore score is sung on air and on Sinsy as its notes say @full", async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectPageErrors(page);
    const app = new AppPage(page);
    await app.open();
    await app.uploadBytes("Evening song.mscz", await mscz());
    await app.expectPartNames(PARTS);
    await app.waitAllReady(150_000);
    const problems = async (part: string) => {
        const wav = parseWav(await readFile((await (await app.downloadAudio(part)).path())!));
        return checkPartAudio(wav, JSON.parse(await readFile((await (await app.downloadJson(part)).path())!, "utf8")));
    };
    expect(await problems("Soprano"), "the soprano on air").toEqual([]);

    const onAir = await app.playedAudioSha256("Alto");
    await app.setVoice("Alto", "sinsy");
    await expect.poll(() => app.playedAudioSha256("Alto"), { timeout: 120_000 }).not.toBe(onAir);
    await app.waitReady("Alto");
    // As for songs: Sinsy closes a "t" with complete silence, which the check for dropouts would report.
    const onSinsy = (await problems("Alto")).filter((problem) => !problem.includes(" drops to "));
    expect(onSinsy, "the alto on Sinsy").toEqual([]);
    expect(errors).toEqual([]);
});
