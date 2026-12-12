import { lyricsToSyllables } from "../../sinsyInput";

/** The hint under the lyrics field for a part sung by Sinsy, which sings one syllable per note that starts one. */
export const syllableHint = (draft: string, syllableCount: number): string => {
    const have = lyricsToSyllables(draft).length;
    const plural = syllableCount === 1 ? "" : "s";
    const needs = `This part sings ${syllableCount} syllable${plural}; separate them with spaces or hyphens.`;
    if (have === syllableCount) return needs;
    if (have < syllableCount) return `${needs} Your lyrics have ${have}, so the last one is held to the end.`;
    return `${needs} Your lyrics have ${have}, so the last ${have - syllableCount} won't be sung.`;
};
