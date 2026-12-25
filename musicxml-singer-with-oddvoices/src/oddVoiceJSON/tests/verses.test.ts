import { describe, expect, it } from "vitest";

import { A4, C4, G4, REST, chordNote, note, read, readMeasures } from "./smallScores";

// Scores that write several verses under the same notes (e2e-browser-tests F.15).

/** A note that only the second verse has a word for. */
const secondVerse = (step: string, text: string) =>
    note(step).replace("</note>", `<lyric number="2"><text>${text}</text></lyric></note>`);

describe("a score with several verses", () => {
    it("sings only the first, on both engines", () => {
        const [part] = read(note("C", "Praise", "Sing", "Glo"), note("G", "him", "now", "ry"), note("A", "all", "too"));
        expect(part.lyrics).toBe("Praise him all");
        expect(part.starts).toEqual([0, 0.5, 1]);
        expect(part.uscore).toEqual([
            "note 480 praise 60 0 0 0 0 0",
            "note 480 him 67 0 0 0 0 0",
            "note 480 all 69 0 0 0 0 0",
        ]);
    });

    it("sings the same as the score with its first verse alone", () => {
        const verses = read(note("C", "love", "hate"), note("G", "-", "-"), REST, note("A", "me", "you"));
        expect(verses).toEqual(read(note("C", "love"), note("G", "-"), REST, note("A", "me")));
    });

    it("goes by the verses' numbers, not the order they are written in", () => {
        const lyric = (number: string, text: string) => `<lyric number="${number}"><text>${text}</text></lyric>`;
        const withLyrics = (step: string, ...lyrics: string[]) =>
            note(step).replace("</note>", `${lyrics.join("")}</note>`);
        const [part] = read(
            withLyrics("C", lyric("10", "ten"), lyric("2", "two")),
            withLyrics("G", lyric("2", "too"), lyric("10", "then"))
        );
        expect(part.lyrics).toBe("two too");
        const [named] = read(withLyrics("C", lyric("part1verse2", "lo"), lyric("part1verse1", "la")));
        expect(named.lyrics).toBe("la");
    });

    it("sings one of two verses that have no number", () => {
        const [part] = read(note("C", "la", "lo").replace(/ number="\d"/g, ""));
        expect(part.lyrics).toBe("la");
    });

    it("holds the first verse's word over a note that only the second has a word for", () => {
        const [part] = read(note("C", "la", "ma"), secondVerse("G", "ny"), note("A", "lo", "me"));
        expect(part.lyrics).toBe("la lo");
        expect(part.pitches).toEqual([
            [0, C4],
            [0.5, G4],
            [1, A4],
        ]);
        expect(part.starts).toEqual([0, 1]);
    });

    it("sings a refrain written only in the second verse's line, with its pickup, then the first verse again", () => {
        const [part] = readMeasures(
            [note("C", "my", "your"), note("G", "love", "dove"), note("A"), secondVerse("G", "O")],
            [secondVerse("C", "come"), secondVerse("G", "to"), note("A"), secondVerse("A", "me")],
            [note("C", "now", "then")]
        );
        expect(part.lyrics).toBe("my love O come to me now");
    });

    it("sings a second ending, which only the second verse has words for", () => {
        const [part] = readMeasures([note("C", "la", "ma")], [note("G", "end")], [secondVerse("A", "stop")]);
        expect(part.lyrics).toBe("la end stop");
    });

    it("gives every note of a chord the first verse", () => {
        const parts = read(note("C", "la", "ma"), chordNote("G"), note("G", "lo", "me"), chordNote("A"));
        expect(parts.map((part) => part.lyrics)).toEqual(["la lo", "la lo"]);
    });

    it("chooses each voice's verse on its own", () => {
        const alto = secondVerse("C", "low").replace("<voice>1</voice>", "<voice>2</voice>");
        const parts = read(note("G", "high"), "<backup><duration>1</duration></backup>", alto);
        expect(parts.map((part) => part.lyrics)).toEqual(["high", "low"]);
    });
});
