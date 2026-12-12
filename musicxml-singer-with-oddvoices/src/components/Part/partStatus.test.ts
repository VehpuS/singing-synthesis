import { describe, expect, it } from "vitest";

import { partStatus } from "./partStatus";
import { DEFAULT_PART_MIX } from "../../playback/mix";

describe("partStatus", () => {
    it("is generating until the part's first audio arrives", () => {
        expect(partStatus({ hasAudio: false })).toEqual({
            state: "generating",
            chip: { text: "Generating…", busy: true },
        });
    });

    it("has failed when generation failed and there is no audio to play", () => {
        expect(partStatus({ hasAudio: false, failed: true })).toEqual({
            state: "failed",
            chip: { text: "Failed", error: true },
        });
    });

    it("stays ready when a change fails and the previous audio is kept", () => {
        expect(partStatus({ hasAudio: true, failed: true })).toEqual({ state: "ready" });
    });

    it("is regenerating while new audio is made for a part that has audio", () => {
        expect(partStatus({ hasAudio: true, regenerating: true, mix: { ...DEFAULT_PART_MIX, soloed: true } })).toEqual({
            state: "regenerating",
            chip: { text: "Regenerating…", busy: true },
        });
    });

    it("says when a ready part is muted, soloed or silenced by another part's solo, in that order", () => {
        const mix = DEFAULT_PART_MIX;
        expect(partStatus({ hasAudio: true, mix }).chip).toBeUndefined();
        // A muted part is silent even when soloed.
        const mutedSolo = partStatus({ hasAudio: true, mix: { ...mix, soloed: true, muted: true }, anySoloed: true });
        expect(mutedSolo.chip?.text).toBe("Muted");
        expect(partStatus({ hasAudio: true, mix: { ...mix, soloed: true }, anySoloed: true }).chip?.text).toBe("Solo");
        expect(partStatus({ hasAudio: true, mix: { ...mix, muted: true }, anySoloed: true }).chip?.text).toBe("Muted");
        expect(partStatus({ hasAudio: true, mix, anySoloed: true }).chip?.text).toBe("Silenced by solo");
    });
});
