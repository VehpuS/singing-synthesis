import type { SplitParams } from "../../oddVoiceJSON";

export interface PartLabels {
    /** The card's heading: the part's name in the score. */
    name: string;
    /** Secondary text for a part that was split, e.g. "Voice 2 · chord 1 of 2"; empty otherwise. */
    detail: string;
    /**
     * The part's unique name for assistive technology: its region, and the targets of its controls ("Mute <label>"),
     * e.g. "Soprano, voice 2, chord 1 of 2". Split parts share a heading, so the heading alone is not unique.
     */
    label: string;
}

/** How a part is named on its card (openspec accessible-part-mixer-controls, `part-cards` "Split part heading"). */
export const partLabels = ({
    partIdx,
    partName,
    numVoices,
    voice,
    largestChordLvl,
    chordLevel,
}: SplitParams): PartLabels => {
    const name = partName.trim() || `Part ${partIdx + 1}`;
    const details = [
        ...(numVoices > 1 ? [`voice ${voice}`] : []),
        ...(largestChordLvl > 1 ? [`chord ${chordLevel} of ${largestChordLvl}`] : []),
    ];
    const detail = details.join(" · ");
    return {
        name,
        detail: detail && detail[0].toUpperCase() + detail.slice(1),
        label: [name, ...details].join(", "),
    };
};
