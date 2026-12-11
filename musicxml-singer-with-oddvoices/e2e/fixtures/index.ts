import { fileURLToPath } from "node:url";

/** Absolute path of a file, given relative to this e2e/fixtures/ folder. */
const fromHere = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

/** Score fixtures the scenarios upload. */
export const FIXTURES = {
    /**
     * Soprano, Alto, Tenor, Bass; 8 bars of 4/4 at 120 bpm (16 s); one word per half note; Alto rests in bar 4
     * (6–8 s). Parts start on C5, E4, G3 and C3, the tones the fake synthesizer plays.
     * Its conversion is pinned in `satb-short.oddvoices.json` (by `src/oddVoiceJSON/tests/satbShort.test.ts`).
     */
    satbShort: fromHere("satb-short.musicxml"),
    /** Well-formed XML that is not a MusicXML score. */
    notMusicXml: fromHere("not-musicxml.xml"),
    /** One part whose chords split into three levels. */
    chordExample: fromHere("../../../test_music_sheets/chord-example.xml"),
} as const;
