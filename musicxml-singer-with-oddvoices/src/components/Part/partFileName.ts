import type { SplitParams } from "../../oddVoiceJSON";

/** Characters that no common file system accepts in a name. */
const UNSAFE = /[/\\:*?"<>|]/g;

/**
 * The name a part's downloads are saved under (openspec accessible-part-mixer-controls, `part-cards` "Download
 * names"): the part name, then the voice when the part was split into voices, then the chord level when it has
 * chords, e.g. `Soprano_(voice_2)_chord-level_1-2.wav`. A part with no name is called by its number.
 */
export const partFileName = (
    { partIdx, partName, numVoices, voice, largestChordLvl, chordLevel }: SplitParams,
    extension: "wav" | "json"
): string => {
    const name = partName.trim().replace(UNSAFE, "-") || `Part ${partIdx + 1}`;
    const voicePart = numVoices > 1 ? `_(voice_${voice})` : "";
    const chordPart = largestChordLvl > 1 ? `_chord-level_${chordLevel}-${largestChordLvl}` : "";
    return `${name}${voicePart}${chordPart}.${extension}`;
};
