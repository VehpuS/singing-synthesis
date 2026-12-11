import { describe, expect, it } from "vitest";

import { createSplitOddVoiceJsonInputsFromMusicXml } from "..";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";

import TWO_VOICES from "../../../e2e/fixtures/two-voices.musicxml?raw";

// Browser-test fixture with two voices in one part (e2e/fixtures/two-voices.musicxml): the browser tests rely on it
// splitting into one part per voice. Both tests are expected to fail today (it.fails), so Vitest reports them once
// they pass; then turn them into plain `it`:
// - every voice is listed once per voice in the part (4 outputs for 2 voices): follow-up F.11 in
//   openspec/changes/e2e-browser-tests/tasks.md;
// - voice 2 loses the space between words at the bar line ("low anddeep seas"): follow-up F.12.

describe("two-voices browser-test fixture", () => {
    const outputs = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(TWO_VOICES));

    it.fails("splits the part into one output per voice (F.11)", () => {
        expect(outputs.map((o) => o.splitParams)).toEqual([
            { partIdx: 0, partName: "Women", voice: 1, chordLevel: 1, largestChordLvl: 1, numVoices: 2 },
            { partIdx: 0, partName: "Women", voice: 2, chordLevel: 1, largestChordLvl: 1, numVoices: 2 },
        ]);
    });

    it.fails("gives each voice its own words, notes and pitch (F.11, F.12)", () => {
        const [upper, lower] = outputs.map((o) => o.output);
        expect(upper.lyrics).toBe("high and bright skies");
        expect(lower.lyrics).toBe("low and deep seas");
        for (const voice of [upper, lower]) {
            expect(voice.events.filter((e) => e.type === "noteOn").map((e) => e.time)).toEqual([0, 1, 2, 3]);
            expect(Math.max(...voice.events.map((e) => e.time))).toBe(4);
        }
        const firstFrequency = (events: typeof upper.events) =>
            events.find((e) => e.type === "setTargetFrequency")?.frequency;
        expect(firstFrequency(upper.events)).toBeCloseTo(523.25, 1);
        expect(firstFrequency(lower.events)).toBeCloseTo(440, 1);
    });
});
