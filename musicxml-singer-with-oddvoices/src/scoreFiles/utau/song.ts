// A song from a singing editor, UTAU or OpenUtau, before it becomes MusicXML (openspec/changes/import-utau-projects).
// The readers of both formats give this, and `songToMusicXml` takes it. Times are in ticks, 480 to a quarter note, as
// both editors count, and pitches are MIDI numbers (60 is C4).

export const TICKS_PER_QUARTER = 480;
export const TICKS_PER_WHOLE = 4 * TICKS_PER_QUARTER;

export interface SongNote {
    start: number;
    length: number;
    pitch: number;
    /** As the file has it: a word, "+" for the next syllable of the word before, "a か" and so on. */
    lyric: string;
}

export interface SongTrack {
    name: string;
    /** The language of its lyrics ("en", "ja", "zh"), when the file says which. */
    language?: string;
    notes: readonly SongNote[];
}

export interface Tempo {
    at: number;
    /** Quarter notes a minute. */
    bpm: number;
}

export interface TimeSignature {
    /** The first bar it holds for, counted from 0. */
    bar: number;
    beats: number;
    beatType: number;
}

export interface Song {
    title?: string;
    tracks: readonly SongTrack[];
    tempos: readonly Tempo[];
    timeSignatures: readonly TimeSignature[];
    /** The tonic of its major key, 0 (C) to 11 (B). */
    key?: number;
}

/** Where a syllable stands in its word, in MusicXML's terms. */
export type Syllabic = "single" | "begin" | "middle" | "end";

export interface Syllable {
    text: string;
    syllabic: Syllabic;
    /** The language it is written in, for `xml:lang`. */
    language?: string;
}

/** A note as it is written: with the one syllable that starts on it, or none when it holds the one before. */
export interface SungNote {
    start: number;
    length: number;
    pitch: number;
    syllable?: Syllable;
}

export const endOf = (note: { start: number; length: number }): number => note.start + note.length;

/**
 * A track's notes as one singer can sing them, in order (Decision 3): a note still sounding when the next starts is cut
 * short there, and of notes that start together the longest is kept.
 */
export const oneAtATime = (notes: readonly SongNote[]): SongNote[] => {
    const sorted = notes.filter((note) => note.length > 0).sort((a, b) => a.start - b.start || b.length - a.length);
    const kept = sorted.filter((note, i) => note.start !== sorted[i - 1]?.start);
    return kept.map((note, i) => ({
        ...note,
        length: Math.min(endOf(note), kept[i + 1]?.start ?? Infinity) - note.start,
    }));
};
