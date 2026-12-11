import { describe, expect, it } from "vitest";

import { createSplitOddVoiceJsonInputsFromMusicXml } from "..";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";

import SATB_SHORT from "../../../e2e/fixtures/satb-short.musicxml?raw";

// The browser tests (e2e/) rely on this fixture converting exactly like this. The full conversion is pinned in
// e2e/fixtures/satb-short.oddvoices.json, which the download scenarios compare against; after an intended
// conversion change, update it with `npx vitest run -u` and review the diff.

const convert = () => createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(SATB_SHORT));

const noteOnTimes = (events: { type: string; time: number }[]) =>
    events.filter((e) => e.type === "noteOn").map((e) => e.time);

describe("satb-short browser-test fixture", () => {
    it("splits into one part per voice, in score order", () => {
        expect(convert().map((o) => o.splitParams)).toEqual(
            ["Soprano", "Alto", "Tenor", "Bass"].map((partName, partIdx) => ({
                partIdx,
                partName,
                voice: 1,
                chordLevel: 1,
                largestChordLvl: 1,
                numVoices: 1,
            }))
        );
    });

    it("sings one word per half note, and the Alto rests in bar 4", () => {
        const [soprano, alto, tenor, bass] = convert().map((o) => o.output);
        const allWords = "Sing we now a song of light ring the bells through day and night sing on";

        for (const part of [soprano, tenor, bass]) {
            expect(part.lyrics).toBe(allWords);
            expect(noteOnTimes(part.events)).toEqual([...Array(16).keys()].map((i) => i));
        }
        expect(alto.lyrics).toBe(allWords.replace(" light ring", ""));
        expect(noteOnTimes(alto.events)).toEqual([0, 1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 15]);
    });

    it("lasts 16 seconds at 120 bpm", () => {
        for (const { output } of convert()) {
            expect(Math.max(...output.events.map((e) => e.time))).toBe(16);
        }
    });

    it("starts each part on its own pitch (the fake synthesizer's tone)", () => {
        const firstFrequency = (events: { type: string; frequency: number }[]) =>
            events.find((e) => e.type === "setTargetFrequency")?.frequency;
        expect(convert().map((o) => firstFrequency(o.output.events))).toEqual([
            expect.closeTo(523.25, 2), // C5
            expect.closeTo(329.63, 2), // E4
            expect.closeTo(196.0, 2), // G3
            expect.closeTo(130.81, 2), // C3
        ]);
    });

    it("matches the pinned conversion the browser tests use", async () => {
        const pinned = convert().map(({ splitParams, output }) => ({ splitParams, output }));
        await expect(JSON.stringify(pinned, null, 2) + "\n").toMatchFileSnapshot(
            "../../../e2e/fixtures/satb-short.oddvoices.json"
        );
    });
});
