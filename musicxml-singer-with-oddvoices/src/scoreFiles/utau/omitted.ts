/** What a song file has that the app doesn't use, in the order it is told (Decision 6). */
export const OMITTED = ["pitch_bends", "vibrato", "expressions", "audio_tracks"] as const;
export type Omitted = (typeof OMITTED)[number];

/** Those found, each once, in that order. */
export const omittedIn = (found: Record<Omitted, boolean>): Omitted[] => OMITTED.filter((name) => found[name]);
