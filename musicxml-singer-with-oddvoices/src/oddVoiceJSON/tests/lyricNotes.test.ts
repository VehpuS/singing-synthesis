import { describe, expect, it, vi } from "vitest";

import { createSplitOddVoiceJsonInputsFromMusicXml } from "..";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";
import { EventType } from "../oddVoiceHelpers";
import { type LyricNote, lyricNotesFor } from "../lyricNotes";
import { REST, chordNote, note, scoreText } from "./smallScores";

vi.spyOn(console, "log").mockImplementation(() => undefined);
vi.spyOn(console, "info").mockImplementation(() => undefined);

const syllable = (text: string, syllabic: string) => note("C", text).replace("single", syllabic);
const partsOf = (...notes: string[]) => createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(scoreText(notes)));
/** Each note's words, with "-" before one that goes on with a word. */
const shown = (notes: readonly LyricNote[] | undefined) =>
    notes?.map(({ words, continuesWord }) => (continuesWord ? "-" : "") + words).join(" ");

describe("the notes that start a syllable", () => {
    it("say which go on with a word", () => {
        const [part] = partsOf(syllable("sta", "begin"), syllable("tion", "end"), note("E", "mee"));
        expect(part.output.lyrics).toBe("sta tion mee");
        expect(shown(part.lyricNotes)).toBe("1 -1 1");
    });

    it("are as many as the notes oddvoices starts, in every kind of part", () => {
        const scores = [
            [syllable("beau", "begin"), note("D"), syllable("ti", "middle"), REST, syllable("ful", "end")],
            [note("C"), note("D"), REST, note("E")],
            [note("C", "in the"), note("D", "?"), note("E", "2"), note("F", "שלום")],
            [note("C", "la"), note("D", "-"), REST, note("E", "-"), note("F", "...")],
            [syllable("glo", "begin"), syllable("o", "middle"), syllable("ri", "middle"), syllable("a", "end")],
            [syllable("sta", "begin"), chordNote("E"), syllable("tion", "end"), chordNote("F")],
        ];
        for (const notes of scores) {
            for (const { output, lyricNotes } of partsOf(...notes)) {
                expect(lyricNotes).toHaveLength(output.events.filter((e) => e.type === EventType.NoteOn).length);
                const words = lyricNotes.reduce((sum, note) => sum + note.words, 0);
                expect(output.lyrics.split(" ")).toHaveLength(words);
            }
        }
    });

    it("know a chord's lower notes sing the same words", () => {
        const parts = partsOf(syllable("sta", "begin"), chordNote("E"), syllable("tion", "end"), chordNote("F"));
        expect(parts.map(({ lyricNotes }) => shown(lyricNotes))).toEqual(["1 -1", "1 -1"]);
    });

    it("count two words written on one note", () => {
        expect(shown(partsOf(note("C", "in the"), note("D", "sun"))[0].lyricNotes)).toBe("2 1");
    });
});

describe("the notes for edited lyrics", () => {
    const NOTES: LyricNote[] = [
        { words: 1, continuesWord: false },
        { words: 1, continuesWord: true },
        { words: 1, continuesWord: false },
    ];
    const edited = (lyrics: string) => shown(lyricNotesFor(lyrics, "sta tion mee", NOTES));

    it("are the score's while the lyrics are", () => {
        expect(lyricNotesFor("sta tion mee", "sta tion mee", NOTES)).toBe(NOTES);
    });

    it("keep the words that weren't changed", () => {
        expect(edited("sta tion you")).toBe("1 -1 1");
        expect(edited("sta ting mee")).toBe("1 1 1");
        expect(edited("go tion mee")).toBe("1 1 1");
    });

    it("take a hyphen as one word", () => {
        expect(edited("na-tion mee")).toBe("1 -1 1");
        expect(edited("the na-tion")).toBe("1 1 -1");
    });

    it("count a pronunciation as one syllable", () => {
        expect(edited("/@/ /weI/ mee")).toBe("1 1 1");
    });

    it("are unknown when there are more or fewer syllables than notes", () => {
        expect(edited("station mee")).toBeUndefined();
        expect(edited("sta tion for mee")).toBeUndefined();
        expect(edited("")).toBeUndefined();
    });
});
