import { describe, expect, it } from "vitest";

import { createSplitOddVoiceJsonInputsFromMusicXml } from "..";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";
import { generateUscoreForSplit } from "../../sinsyInput";
import { LYRICS_TO_CONSIDER_AS_CONTINUATIONS } from "../lyricsHelpers";
import { EventType } from "../oddVoiceHelpers";

// Notes whose lyric only says that the word before goes on ("-", "_", "..." or an empty text; e2e-browser-tests F.14).

const C4 = 262;
const E4 = 330;
const G4 = 392;
const A4 = 440;

/** A one-beat note; `lyrics` are its verses, in order. With no lyrics it has no lyric element at all. */
const note = (step: string, ...lyrics: string[]) =>
    `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice>${lyrics
        .map((text, i) => `<lyric number="${i + 1}"><syllabic>single</syllabic><text>${text}</text></lyric>`)
        .join("")}</note>`;
const chordNote = (step: string) => note(step).replace("<note>", "<note><chord/>");
const REST = "<note><rest/><duration>1</duration><voice>1</voice></note>";

/** The parts of a one-bar score, at the default 120 bpm: half a second a beat. */
const read = (...notes: string[]) =>
    createSplitOddVoiceJsonInputsFromMusicXml(
        parseXmlText(
            `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
<part-list><score-part id="P1"><part-name>Soprano</part-name></score-part></part-list>
<part id="P1"><measure number="1">
<attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes>
${notes.join("\n")}
</measure></part>
</score-partwise>`
        )
    ).map(({ output, splitParams, unparsedPartEvents }) => ({
        lyrics: output.lyrics,
        events: output.events,
        /** [seconds, Hz] of each pitch the voice moves to. */
        pitches: output.events
            .filter((e) => e.type === EventType.SetTargetFrequency)
            .map((e) => [e.time, Math.round(e.frequency)]),
        /** When a new syllable starts. */
        starts: output.events.filter((e) => e.type === EventType.NoteOn).map((e) => e.time),
        uscore: generateUscoreForSplit({ splitParams, noteEvents: unparsedPartEvents.noteEvents }).split("\n").slice(1),
    }));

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
