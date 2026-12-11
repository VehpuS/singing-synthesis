import { fileURLToPath } from "node:url";

/** Absolute path of a file, given relative to this e2e/ folder. */
const fromE2e = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

/** Score fixtures the scenarios upload. */
export const FIXTURES = {
    /** One part whose chords split into three levels. */
    chordExample: fromE2e("../../test_music_sheets/chord-example.xml"),
} as const;
