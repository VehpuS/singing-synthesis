/** What a song file has that the app doesn't use, in the order it is told (Decision 6). */
export const OMITTED = ["pitch_bends", "vibrato", "expressions", "audio_tracks"] as const;
export type Omitted = (typeof OMITTED)[number];

/** Those found, each once, in that order. */
export const omittedIn = (found: Record<Omitted, boolean>): Omitted[] => OMITTED.filter((name) => found[name]);

const NAMES: Record<Omitted, string> = {
    pitch_bends: "pitch bends",
    vibrato: "vibrato",
    expressions: "expressions",
    audio_tracks: "audio tracks",
};

/** The sentence that says what was left out, for the page and the agent tools alike; undefined when nothing was. */
export const importNote = (omitted: readonly Omitted[]): string | undefined => {
    if (omitted.length === 0) return undefined;
    const names = omitted.map((name) => NAMES[name]);
    const list = [names.slice(0, -1).join(", "), names[names.length - 1]].filter(Boolean).join(" and ");
    return `Opened with its notes and words. Not used here: ${list}.`;
};
