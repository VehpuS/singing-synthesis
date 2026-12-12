import { describe, expect, it } from "vitest";

import { partLabels } from "./partLabels";
import type { SplitParams } from "../../oddVoiceJSON";

const part = (overrides: Partial<SplitParams> = {}): SplitParams => ({
    partIdx: 0,
    partName: "Soprano",
    voice: 1,
    chordLevel: 1,
    largestChordLvl: 1,
    numVoices: 1,
    ...overrides,
});

describe("partLabels", () => {
    it("names a part that was not split by its name alone", () => {
        expect(partLabels(part())).toEqual({ name: "Soprano", detail: "", label: "Soprano" });
    });

    it("gives a split part its voice and chord level as secondary text (spec: Split part heading)", () => {
        expect(partLabels(part({ numVoices: 2, voice: 2, largestChordLvl: 2, chordLevel: 1 }))).toEqual({
            name: "Soprano",
            detail: "Voice 2 · chord 1 of 2",
            label: "Soprano, voice 2, chord 1 of 2",
        });
    });

    it("adds only what applies", () => {
        expect(partLabels(part({ numVoices: 2, voice: 1 }))).toMatchObject({
            detail: "Voice 1",
            label: "Soprano, voice 1",
        });
        expect(partLabels(part({ partName: "Piano", largestChordLvl: 3, chordLevel: 2 }))).toMatchObject({
            name: "Piano",
            detail: "Chord 2 of 3",
            label: "Piano, chord 2 of 3",
        });
    });

    it("calls a part with no name by its number", () => {
        expect(partLabels(part({ partName: " ", partIdx: 3 })).name).toBe("Part 4");
    });
});
