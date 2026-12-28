import type { Fraction } from "./fraction";

/**
 * What the app uses of a MuseScore score, between the file (readScore.ts) and MusicXML (toMusicXml.ts). Times are in
 * whole notes from the start of the bar.
 */
export interface MuseScore {
    title?: string;
    /** The languages chosen for its lyrics in MuseScore (lyricsLanguages/saved.ts). */
    languages?: string;
    bars: Bar[];
    parts: Part[];
}

/** What all the parts share in a bar. */
export interface Bar {
    length: Fraction;
    /** As MusicXML writes it: "12", or "X1" and "0" for bars that aren't counted. */
    number: string;
    counted: boolean;
    startsRepeat: boolean;
    /** How often the repeat that ends here is played. */
    endsRepeat?: number;
    /** The endings ("1", "1,2") whose bracket starts here, and the one that ends here. */
    endingStarts?: string;
    endingEnds?: { numbers: string; closed: boolean };
    marks: Mark[];
}

/** Something above the bar that the whole score follows. */
export type Mark =
    | { kind: "tempo"; at: Fraction; bpm: number; hidden: boolean; words: string; metronome?: Metronome }
    | { kind: "segno" | "coda"; at: Fraction }
    | { kind: "fine" | "toCoda" | "daCapo" | "dalSegno"; at: Fraction; words: string };

/** "♩. = 60", as the score shows it. */
export interface Metronome {
    beat: string;
    dots: number;
    perMinute: string;
    inParentheses: boolean;
}

export interface Part {
    name: string;
    shortName?: string;
    /** Percussion: its notes have a place on the staff and no pitch. */
    unpitched: boolean;
    staves: Staff[];
}

export interface Staff {
    clef: string;
    lines: number;
    bars: StaffBar[];
}

export interface StaffBar {
    voices: Event[][];
    keys: Array<{ at: Fraction; fifths: number }>;
    clefs: Array<{ at: Fraction; clef: string }>;
    /** The time signature written here. */
    time?: { beats: string; beatType: string; symbol?: "common" | "cut"; hidden: boolean };
    /** The staff's own signature, whose beats the beams follow. */
    meter: Meter;
    /** How much longer the staff's notes are written than they last, when its signature isn't the others'. */
    stretch: Fraction;
}

/** A time signature's numbers: 6/8 isn't 3/4. */
export interface Meter {
    beats: number;
    beatType: number;
}

/** A chord or a rest. */
export interface Event {
    at: Fraction;
    /** How long it lasts; zero for a grace note. */
    length: Fraction;
    /** The note value it is written with; none for a rest that fills the bar. */
    value?: NoteValue;
    dots: number;
    /** From the outermost to the innermost. */
    tuplets: Tuplet[];
    grace?: "slashed" | "plain";
    hidden: boolean;
    /** How many staves further down the part it is written. */
    staffMove: number;
    /** One of the two notes of a tremolo, each written with the length of both. */
    sharesValue: boolean;
    staccato: boolean;
    /** MuseScore's own word for where the beam breaks ("begin", "no"), when the score sets it. */
    beam?: string;
    /** From low to high; none in a rest. */
    notes: Note[];
    lyrics: Lyric[];
}

export type NoteValue = keyof typeof NOTE_VALUES;

/** MuseScore's names for note values, which are MusicXML's, with their lengths. */
export const NOTE_VALUES = {
    long: [4, 1],
    breve: [2, 1],
    whole: [1, 1],
    half: [1, 2],
    quarter: [1, 4],
    eighth: [1, 8],
    "16th": [1, 16],
    "32nd": [1, 32],
    "64th": [1, 64],
    "128th": [1, 128],
    "256th": [1, 256],
    "512th": [1, 512],
    "1024th": [1, 1024],
} as const satisfies Record<string, Fraction>;

/** `actual` notes in the time of `normal`. The same object for each of its notes. */
export interface Tuplet {
    actual: number;
    normal: number;
}

export interface Note {
    step: string;
    alter: number;
    octave: number;
    tiedFrom: boolean;
    tiedOn: boolean;
    /** A small note that MuseScore doesn't play. */
    cue: boolean;
}

export interface Lyric {
    verse: number;
    syllabic: string;
    text: string;
    held: boolean;
}
