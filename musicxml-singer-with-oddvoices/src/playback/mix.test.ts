import { describe, expect, it } from "vitest";

import { DEFAULT_PART_MIX, type PartMix, effectiveGains } from "./mix";

const PARTS = ["soprano", "alto", "tenor", "bass"] as const;

const mix = (overrides: Partial<Record<(typeof PARTS)[number], Partial<PartMix>>> = {}) =>
    new Map(PARTS.map((part) => [part, { ...DEFAULT_PART_MIX, ...overrides[part] }]));

const gains = (parts: Map<string, PartMix>) => Object.fromEntries(effectiveGains(parts));

describe("effectiveGains", () => {
    it("plays every part at full volume by default", () => {
        expect(gains(mix())).toEqual({ soprano: 1, alto: 1, tenor: 1, bass: 1 });
    });

    it("silences a muted part only", () => {
        expect(gains(mix({ tenor: { muted: true } }))).toEqual({ soprano: 1, alto: 1, tenor: 0, bass: 1 });
    });

    it("plays only the soloed part (spec: Solo one part)", () => {
        expect(gains(mix({ alto: { soloed: true } }))).toEqual({ soprano: 0, alto: 1, tenor: 0, bass: 0 });
    });

    it("leaves a muted soloed part silent (spec: Mute while soloing)", () => {
        const parts = mix({ alto: { soloed: true }, tenor: { soloed: true, muted: true } });

        expect(gains(parts)).toEqual({ soprano: 0, alto: 1, tenor: 0, bass: 0 });
    });

    it("plays an audible part at its volume (spec: Volume on iPhone)", () => {
        expect(gains(mix({ soprano: { volume: 0.3 } }))).toEqual({ soprano: 0.3, alto: 1, tenor: 1, bass: 1 });
        expect(gains(mix({ soprano: { volume: 0.3, soloed: true } }))).toEqual({
            soprano: 0.3,
            alto: 0,
            tenor: 0,
            bass: 0,
        });
    });

    it("clamps volumes to 0..1 and treats a missing number as silent", () => {
        const parts = mix({ soprano: { volume: 1.5 }, alto: { volume: -0.2 }, tenor: { volume: Number.NaN } });

        expect(gains(parts)).toEqual({ soprano: 1, alto: 0, tenor: 0, bass: 1 });
    });

    it("keeps every part silent when all soloed parts are muted", () => {
        expect(gains(mix({ alto: { soloed: true, muted: true } }))).toEqual({ soprano: 0, alto: 0, tenor: 0, bass: 0 });
    });
});
