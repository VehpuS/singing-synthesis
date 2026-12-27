import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { openScore } from ".";
import { SCORE_FILE_MESSAGES } from "./errors";
import { containerXml, makeZip } from "./testZip";
import { importNote } from "./utau/omitted";
import { partsOf } from "./utau/tests/smallSongs";

const fixture = (name: string) => new Uint8Array(readFileSync(resolve(__dirname, "../../e2e/fixtures", name)));
const bytesOf = (text: string) => new TextEncoder().encode(text);
const LEFT_OUT = "Opened with its notes and words. Not used here: ";

describe("openScore", () => {
    it("reads MusicXML as it is, with nothing to say about it", async () => {
        const bytes = fixture("satb-short.musicxml");
        expect(await openScore(bytes, "satb-short.musicxml")).toEqual({ musicXml: new TextDecoder().decode(bytes) });
    });

    it("opens an OpenUtau project by what it holds, whatever its name", async () => {
        const { musicXml, importNote } = await openScore(fixture("night-train.ustx"), "song.txt");
        const parts = partsOf(musicXml);
        expect(parts.map((part) => part.splitParams.partName)).toEqual(["Lead", "Harmony"]);
        expect(parts[0].generatedLyrics).toBe("night train car ry me home");
        expect(importNote).toBe(`${LEFT_OUT}pitch bends, vibrato, expressions and audio tracks.`);
    });

    it("opens a UTAU song in Shift-JIS, after a byte order mark or blank lines too", async () => {
        const { musicXml, importNote } = await openScore(fixture("sakura-shift-jis.ust"), "sakura.ust");
        expect(partsOf(musicXml)[0].splitParams.partName).toBe("桜");
        expect(musicXml).toMatch(/>さ<\/text>/);
        expect(importNote).toBeUndefined();

        const plain = "[#SETTING]\nTempo=120\n[#0000]\nLength=480\nLyric=la\nNoteNum=60\n[#TRACKEND]\n";
        for (const start of ["\uFEFF", "\r\n\r\n"]) {
            const opened = await openScore(bytesOf(start + plain), "la.ust");
            expect(partsOf(opened.musicXml)[0].generatedLyrics).toBe("la");
        }
    });

    it("says why a damaged song can't be opened", async () => {
        const text = new TextDecoder().decode(fixture("night-train.ustx")).replace("tracks:", "tracks: [");
        await expect(openScore(bytesOf(text), "Night train.ustx")).rejects.toThrow(
            "“Night train.ustx” looks like an OpenUtau project, but it's damaged. Save it again in OpenUtau."
        );
    });

    it("opens a MuseScore score by what it holds, whatever its name", async () => {
        const score = new TextDecoder().decode(fixture("evening-song.mscx"));
        const archive = [
            { name: "META-INF/container.xml", data: containerXml({ path: "Evening song.mscx" }) },
            { name: "Evening song.mscx", data: score },
        ];
        for (const [bytes, name] of [
            [await makeZip(archive), "Evening song.mscz"],
            [await makeZip(archive), "score.zip"],
            [bytesOf(score), "Evening song.mscx"],
            [bytesOf(`\uFEFF${score}`), "score.xml"],
        ] as const) {
            const { musicXml, importNote } = await openScore(bytes, name);
            const parts = partsOf(musicXml);
            expect(parts.map((part) => part.splitParams.partName)).toEqual(["Soprano", "Alto", "Tenor", "Bass"]);
            expect(parts[0].generatedLyrics).toBe("Eve ning falls on all the hills");
            expect(importNote).toBeUndefined();
        }
    });

    it("says what is wrong with a MuseScore score in MuseScore's terms", async () => {
        const score = new TextDecoder().decode(fixture("evening-song.mscx"));
        const cut = (await makeZip([{ name: "a.mscx", data: score }])).subarray(0, 200);
        await expect(openScore(cut, "a.mscz")).rejects.toThrow(SCORE_FILE_MESSAGES.damagedMuseScore("a.mscz"));
        await expect(openScore(cut, "a.mxl")).rejects.toThrow(SCORE_FILE_MESSAGES.damaged("a.mxl"));
        const withType = score.replace("<museScore", "<!DOCTYPE museScore><museScore");
        await expect(openScore(bytesOf(withType), "a.mscx")).rejects.toThrow(
            SCORE_FILE_MESSAGES.damagedMuseScore("a.mscx")
        );
    });

    it("leaves MusicXML that quotes a project's first line to the MusicXML reader", async () => {
        const text = "<score-partwise>\nustx_version: 1\n</score-partwise>";
        expect(await openScore(bytesOf(text), "a.xml")).toEqual({ musicXml: text });
    });
});

describe("importNote", () => {
    it("names what was left out in one sentence, and says nothing when nothing was", () => {
        expect(importNote([])).toBeUndefined();
        expect(importNote(["vibrato"])).toBe(`${LEFT_OUT}vibrato.`);
        expect(importNote(["vibrato", "expressions"])).toBe(`${LEFT_OUT}vibrato and expressions.`);
    });
});
