import { describe, expect, it } from "vitest";

import { LYRICS_TO_CONSIDER_AS_CONTINUATIONS } from "../lyricsHelpers";
import { A4, C4, E4, G4, REST, chordNote, note, read } from "./smallScores";

// Notes whose lyric only says that the word before goes on ("-", "_", "..." or an empty text; e2e-browser-tests F.14).

describe("a note whose lyric is a continuation mark", () => {
    it("moves the held word to the note's pitch", () => {
        const [part] = read(note("C", "la"), note("G", "-"), note("A", "lo"));
        expect(part.lyrics).toBe("la lo");
        expect(part.pitches).toEqual([
            [0, C4],
            [0.5, G4],
            [1, A4],
        ]);
        expect(part.starts).toEqual([0, 1]);
        // Sinsy: one melisma over C4 and G4, then a new syllable.
        expect(part.uscore).toEqual([
            "note 480 la 60 0 0 0 1 0",
            "note 480 la 67 0 0 0 3 0",
            "note 480 lo 69 0 0 0 0 0",
        ]);
    });

    it.each(LYRICS_TO_CONSIDER_AS_CONTINUATIONS)("sings %j like a note with no lyric", (mark) => {
        const marked = read(note("C", "love"), note("G", mark), note("A", mark), note("A", mark), note("C", "me"));
        const unmarked = read(note("C", "love"), note("G"), note("A"), note("A"), note("C", "me"));
        expect(marked).toEqual(unmarked);
        expect(marked[0].lyrics).toBe("love me");
        expect(marked[0].starts).toEqual([0, 2]);
    });

    it("holds every note of a chord on its own pitch", () => {
        const parts = read(note("C", "la"), chordNote("E"), note("G", "-"), chordNote("A"));
        expect(parts.map((part) => part.lyrics)).toEqual(["la", "la"]);
        expect(parts.map((part) => part.pitches)).toEqual([
            [
                [0, C4],
                [0.5, G4],
            ],
            [
                [0, E4],
                [0.5, A4],
            ],
        ]);
    });

    it("starts a sound of its own after a rest, apart from the word before", () => {
        const [part] = read(note("C", "love"), REST, note("G", "-"), note("C", "me"));
        expect(part.lyrics).toBe("love ve me");
        expect(part.starts).toEqual([0, 1, 1.5]);
        expect(part.uscore).toEqual([
            "note 480 love 60 0 0 0 0 0",
            "rest 480",
            "note 480 ve 67 0 0 0 0 0",
            "note 480 me 60 0 0 0 0 0",
        ]);
    });

    it("sings 'ah' when no word came before it", () => {
        const [part] = read(note("C", "-"), note("G", "la"));
        expect(part.lyrics).toBe("ah la");
        expect(part.starts).toEqual([0, 0.5]);
        expect(part.uscore).toEqual(["note 480 ah 60 0 0 0 0 0", "note 480 la 67 0 0 0 0 0"]);
    });

    it("in a second verse, leaves the note the first verse's word and pitch", () => {
        const [part] = read(note("C", "la"), note("G", "lo", "-"), REST, note("A", "me", "-"));
        expect(part.lyrics).toBe("la lo me");
        expect(part.pitches).toEqual([
            [0, C4],
            [0.5, G4],
            [1.5, A4],
        ]);
        expect(part.starts).toEqual([0, 0.5, 1.5]);
    });
});
