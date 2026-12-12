// Kept apart from index.ts so the Sinsy worker can use them without the score-reading code.

/** The tempo passed to Sinsy with `-t`. At 60 bpm a beat is one second. */
export const SINSY_TEMPO = 60;
/** Sinsy's ticks per beat, so ticks per second at {@link SINSY_TEMPO}. */
export const TICKS_PER_SECOND = 960;
