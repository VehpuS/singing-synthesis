import { compare, type Fraction } from "./fraction";
import type { Bar, Note } from "./score";
import type { Signature } from "./signatures";
import type { TempoMark } from "./tempos";

// What the readers of a score's staves and voices share.

/** A place in the score: a bar and a time in it. */
export type Place = readonly [bar: number, at: Fraction];
export const before = (a: Place, b: Place) => a[0] < b[0] || (a[0] === b[0] && compare(a[1], b[1]) < 0);

/** What is gathered from every staff and belongs to the whole score. */
export interface Shared {
    bars: Bar[];
    tempos: TempoMark[];
}

/** An ottava line over a staff: its notes sound this many semitones from where they are written. */
export interface Ottava {
    from: Place;
    to?: Place;
    semitones: number;
}

/** Where a percussion note is written, by its MIDI number. */
export type DrumLines = Map<number, number>;

/** What reading one staff needs and gathers. */
export interface StaffContext {
    shared: Shared;
    drums?: DrumLines;
    ottavas: Ottava[];
    /** Notes whose octave waits until every ottava's end is known. */
    pitches: Array<{ note: Note; pitch: number; place: Place }>;
    signature: Signature;
}
