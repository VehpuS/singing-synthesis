import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { SplitParams } from "../../src/oddVoiceJSON";
import type { OddVoiceJSON } from "../../src/oddVoiceJSON/oddVoiceHelpers";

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
    /** satbShort plus copies of its Soprano and Bass ("Soprano 2", "Bass 2"): six parts, for layout checks. */
    sixParts: fromHere("six-parts.musicxml"),
    /** One part, "Women", with two voices on one staff (4 s; voice 1 starts on C5, voice 2 on A4). */
    twoVoices: fromHere("two-voices.musicxml"),
    /**
     * One part, "Voice", with two verses and a repeat with two endings: 10 s as the repeat is written ("love comes home
     * hope stays on now"), 6 s once through with one verse.
     */
    twoVerses: fromHere("two-verses.musicxml"),
    /**
     * An OpenUtau project written for these tests: "Lead" and "Harmony" sing "night train carry me home" (4 s), and a
     * third track has only audio. It has some of everything the app leaves out.
     */
    openUtauProject: fromHere("night-train.ustx"),
    /** A UTAU song written for these tests, as UTAU saves one: Shift-JIS, "さくら さくら", 4 s. */
    utauSong: fromHere("sakura-shift-jis.ust"),
    /**
     * A MuseScore 4.6 score written for these tests, unpacked: Soprano, Alto, Tenor and Bass sing "Evening falls on
     * all the hills", a bar of 4/4 at 90 and, after a hidden tempo mark, one at 72 (6 s).
     */
    museScore: fromHere("evening-song.mscx"),
    /** Well-formed XML that is not a MusicXML score. */
    notMusicXml: fromHere("not-musicxml.xml"),
    /** One part whose chords split into three levels. */
    chordExample: fromHere("../../../test_music_sheets/chord-example.xml"),
    /** One part, "Piano", with notes but no lyrics; its chords split into four levels. */
    noLyrics: fromHere("../../../test_music_sheets/tempo-example.xml"),
} as const;

/**
 * Every score the project tests conversion with, by file name: this folder's MusicXML, `test_music_sheets/` and
 * the conversion fixtures in `src/oddVoiceJSON/tests/`. Read from disk, so a new fixture is included automatically.
 * The full lane generates and checks the audio of each.
 */
export const ALL_SCORES: Record<string, string> = Object.fromEntries(
    [
        ["./", /\.musicxml$/],
        ["../../../test_music_sheets/", /\.xml$/],
        ["../../src/oddVoiceJSON/tests/", /\.musicxml$/],
    ].flatMap(([folder, pattern]) =>
        readdirSync(fromHere(folder as string))
            .filter((name) => (pattern as RegExp).test(name))
            .sort()
            .map((name) => [name, fromHere(`${folder}${name}`)])
    )
);

/** One part of a pinned conversion: what the app splits off and the JSON it synthesizes (and offers to download). */
export interface PinnedPart {
    splitParams: SplitParams;
    output: OddVoiceJSON;
}

/** satb-short's conversion as pinned by `src/oddVoiceJSON/tests/satbShort.test.ts`. */
export const SATB_SHORT_PINNED: PinnedPart[] = JSON.parse(readFileSync(fromHere("satb-short.oddvoices.json"), "utf8"));
