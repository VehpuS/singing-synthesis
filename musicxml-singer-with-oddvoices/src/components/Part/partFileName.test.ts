import { describe, expect, it } from "vitest";

import { partFileName } from "./partFileName";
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

describe("partFileName", () => {
    it("names a part that was not split after the part alone", () => {
        expect(partFileName(part(), "wav")).toBe("Soprano.wav");
        expect(partFileName(part(), "json")).toBe("Soprano.json");
    });

    it("adds the voice and the chord level of a split part (spec: Download names)", () => {
        const split = part({ numVoices: 2, voice: 2, largestChordLvl: 2, chordLevel: 1 });
        expect(partFileName(split, "wav")).toBe("Soprano_(voice_2)_chord-level_1-2.wav");
    });

    it("adds only what applies", () => {
        expect(partFileName(part({ numVoices: 2, voice: 1 }), "wav")).toBe("Soprano_(voice_1).wav");
        expect(partFileName(part({ largestChordLvl: 3, chordLevel: 2 }), "json")).toBe("Soprano_chord-level_2-3.json");
    });

    it("keeps spaces but replaces characters file systems refuse", () => {
        expect(partFileName(part({ partName: "Alto 1/2" }), "wav")).toBe("Alto 1-2.wav");
        expect(partFileName(part({ partName: 'Tenor: "solo"?' }), "wav")).toBe("Tenor- -solo--.wav");
    });

    it("calls a part with no name by its number", () => {
        expect(partFileName(part({ partName: "  ", partIdx: 2 }), "wav")).toBe("Part 3.wav");
    });
});
