import type { PartMix } from "../../playback/mix";

export type PartState = "generating" | "regenerating" | "failed" | "ready";

export interface PartStatus {
    state: PartState;
    /** The card's status chip, when there is something to say; a ready part at its defaults has none. */
    chip?: { text: string; busy?: boolean; error?: boolean };
}

export interface PartStatusInput {
    hasAudio: boolean;
    regenerating?: boolean;
    /** The part's latest generation failed. With audio, the part keeps playing its previous audio. */
    failed?: boolean;
    mix?: PartMix;
    /** Some part (this or another) is soloed. */
    anySoloed?: boolean;
}

/**
 * A part's state and the status its card shows (openspec accessible-part-mixer-controls, design Decision 1 and the
 * approved mockup): generating its first audio, failed with no audio, regenerating after a change, or ready; a ready
 * part also says when it is muted, soloed or silenced by another part's solo.
 */
export const partStatus = ({ hasAudio, regenerating, failed, mix, anySoloed }: PartStatusInput): PartStatus => {
    if (!hasAudio) {
        return failed
            ? { state: "failed", chip: { text: "Failed", error: true } }
            : { state: "generating", chip: { text: "Generating…", busy: true } };
    }
    if (regenerating) return { state: "regenerating", chip: { text: "Regenerating…", busy: true } };
    // Muted first: a muted part is silent even when it is soloed.
    if (mix?.muted) return { state: "ready", chip: { text: "Muted" } };
    if (mix?.soloed) return { state: "ready", chip: { text: "Solo" } };
    if (anySoloed) return { state: "ready", chip: { text: "Silenced by solo" } };
    return { state: "ready" };
};
