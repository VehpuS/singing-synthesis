import { describe, expect, it } from "vitest";

import { EventType, type OddVoiceJSON, createdOddVoiceJSONEvent } from "../oddVoiceJSON/oddVoiceHelpers";
import type { LyricNote } from "../oddVoiceJSON/lyricNotes";
import { type EngineReadings, fitSyllables } from "./fitSyllables";

/** How the engine reads each word or piece of one, copied from it. */
const READINGS = new Map(
    `lala: l A l @ | video: v I d i j oU | vi: v aI | de: d i | o: oU | all: A l | allthe: {} l T E | allthe'': {} l T E | fr: f r | om: oU m | from: f r @ m
    ce: k E | le: l @ | bra: b r A | celebration: s E l @ b r eI S @ n | our: aU w @\` | mother: m @ D @\`
    below: b I l oU | window: w I n d oU
    sta: s t @ | tion: t I oU n | tion'': t I oU n | station: s t eI S @ n | did: d I d | n't: n t | didn't: d I d @ n t | heaven: h E v @ n
    every: E v r i | fire: f aI j @\` | in: I n | the: D @ | ba: b i j eI | ba'': b {} | mee: m i | sing: s I N
    xa: k s {} | xation: k s {} t I oU n | spired: s p I r E d | inspired: I n s p aI j @\` d | away: @ w eI | shh: S h
    ma: m A | chine: tS I n E | machine: m @ S i n | nothing: n @ T I N | extra: E k s t r @ | tv: t i v i | tv'': t v
    /hEloU/: h E l oU | /@/: @ | /Sa/: S A | /lOm/: l A m`
        .split(/\n|\|/)
        .map((line) => line.trim().split(": "))
        .map(([word, phonemes]) => [word, ["_", ...phonemes.split(" "), "_"]])
);
const NOT_WORDS = new Set(["xation", "allthe", "videomee"]);
const engine: EngineReadings = {
    pronounce: (word) => READINGS.get(word) ?? ["_", "l", "A", "_"],
    isWord: (word) => READINGS.has(word) && !NOT_WORDS.has(word) && !/[/]|''$/.test(word),
};

const event = (eventType: EventType, time: number) => createdOddVoiceJSONEvent({ eventType, time });

/** Lyrics on notes of a second each: "sta-tion mee" is three notes, and "in+the" two words on one. */
const sung = (lyrics: string) => {
    const notes = lyrics
        .split(" ")
        .flatMap((word) => word.split("-").map((text, i) => ({ text: text.replace("+", " "), continuesWord: i > 0 })));
    const input: OddVoiceJSON = {
        lyrics: notes.map(({ text }) => text).join(" "),
        events: [
            ...notes.flatMap((_, i) => [event(EventType.NoteOff, i), event(EventType.NoteOn, i)]),
            event(EventType.NoteOff, notes.length),
        ],
    };
    const lyricNotes = notes.map(({ text, continuesWord }): LyricNote => ({
        words: text.split(" ").length,
        continuesWord,
    }));
    return { input, lyricNotes };
};
const fit = (lyrics: string) => {
    const { input, lyricNotes } = sung(lyrics);
    return fitSyllables(input, lyricNotes, engine);
};
const startsOf = ({ events }: OddVoiceJSON) => events.filter((e) => e.type === EventType.NoteOn).map((e) => e.time);

describe("fitSyllables", () => {
    it("leaves words the engine reads right as they are", () => {
        const { input, lyricNotes } = sung("sing la la mee");
        expect(fitSyllables(input, lyricNotes, engine)).toBe(input);
    });

    it("sings a split word it misreads as it reads the whole word, a syllable a note", () => {
        expect(fit("sta-tion mee").lyrics).toBe("/steI.S@n/ mee");
        expect(fit("ma-chine mee").lyrics).toBe("/m@.Sin/ mee");
        expect(startsOf(fit("sta-tion mee"))).toEqual([0, 1, 2]);
    });

    it("joins up a split word, though it reads each piece with one vowel, so its consonants are sung", () => {
        expect(fit("ce-le-bra-tion mee").lyrics).toBe("/sE.l@.breI.S@n/ mee");
        expect(fit("la-la mee").lyrics).toBe("/lA.lA/ mee");
    });

    it("reads words that the score joins one by one", () => {
        // Some scores mark the notes of "all the" as one word. By its letters it is "al-theh".
        expect(fit("all-the mee").lyrics).toBe("/Al.D@/ mee");
        expect(fit("vi-de-o-mee").lyrics).toBe("/vI.di.joU.mi/");
    });

    it("sings a repeated syllable the same each time", () => {
        expect(fit("la-la-la mee").lyrics).toBe("/lA.lA.lA/ mee");
    });

    it("gives a note whose text has no vowel one, so the next word isn't sung on it", () => {
        expect(fit("shh mee").lyrics).toBe("/S@h/ mee");
        expect(fit("fr-om mee").lyrics).toBe("/froU.oUm/ mee");
    });

    it("starts a word again after a rest inside it", () => {
        const { input, lyricNotes } = sung("ce-le-bra-tion");
        // The second note stops halfway.
        const events = [...input.events];
        events.splice(4, 0, event(EventType.NoteOff, 1.5));
        expect(fitSyllables({ ...input, events }, lyricNotes, engine).lyrics).toBe("/sE.l@/ /breI.S@n/");
    });

    it("gives a piece with no vowel its own", () => {
        expect(fit("did-n't mee").lyrics).toBe("/dI.d@nt/ mee");
    });

    it("reads capitals and punctuation as the engine does", () => {
        expect(fit("Sta-tion, mee").lyrics).toBe("/steI.S@n/ mee");
    });

    it("sings a misread piece on one vowel when the whole word doesn't fit", () => {
        expect(fit("xa-tion mee").lyrics).toBe("/ks{}.S@n/ mee");
    });

    it("divides a note between the syllables written on it, holding the full vowel", () => {
        const heaven = fit("heaven mee");
        expect(heaven.lyrics).toBe("/hE.v@n/ mee");
        expect(startsOf(heaven)).toEqual([0, 0.5, 1]);
        const away = fit("away mee");
        expect(away.lyrics).toBe("/@.weI/ mee");
        expect(startsOf(away)).toEqual([0, 0.25, 1]);
        expect(fit("nothing").lyrics).toBe("/n@.TIN/");
        expect(fit("extra").lyrics).toBe("/Ek.str@/");
    });

    it("holds the syllable with the word's weight, and gives the last one time to fade", () => {
        const startsIn = (word: string) => {
            const { input, lyricNotes } = sung(word);
            const events = input.events.map((e) => ({ ...e, time: e.time * 2 }));
            return startsOf(fitSyllables({ ...input, events }, lyricNotes, engine));
        };
        expect(startsIn("our")).toEqual([0, 1.5]);
        expect(startsIn("nothing")).toEqual([0, 1.5]);
        expect(startsIn("mother")).toEqual([0, 1.5]);
        expect(startsIn("window")).toEqual([0, 1.5]);
        expect(startsIn("away")).toEqual([0, 0.25]);
        expect(startsIn("below")).toEqual([0, 0.25]);
        expect(startsIn("celebration")).toEqual([0, 1.0, 1.25, 1.5]);
    });

    it("divides a short note evenly", () => {
        const { input, lyricNotes } = sung("heaven mee");
        const events = input.events.map((e) => ({ ...e, time: e.time / 5 }));
        const starts = startsOf(fitSyllables({ ...input, events }, lyricNotes, engine));
        expect(starts).toEqual([0, 0.1, 0.2].map((time) => expect.closeTo(time)));
    });

    it("keeps an ending that has a syllable of its own only in the dictionary on its note", () => {
        const inspired = fit("in-spired mee");
        expect(inspired.lyrics).toBe("/In.spaI.j@`d/ mee");
        expect(startsOf(inspired)).toEqual([0, 1, 1.5, 2]);
    });

    it("sings two words on one note in turn", () => {
        const both = fit("in+the mee");
        expect(both.lyrics).toBe("/In/ /D@/ mee");
        expect(startsOf(both)).toEqual([0, 0.5, 1]);
    });

    it("sings syllables that the dictionary takes for initials", () => {
        expect(fit("ba mee").lyrics).toBe("/bA/ mee");
        expect(fit("tv mee").lyrics).toBe("/ti.vi/ mee");
    });

    it("ends each syllable where the next starts, and leaves the pitches where they were", () => {
        const { input, lyricNotes } = sung("heaven");
        // Held over a second pitch.
        const pitch = createdOddVoiceJSONEvent({ eventType: EventType.SetTargetFrequency, time: 0.25, frequency: 330 });
        const events = [input.events[0], input.events[1], pitch, input.events[2]];
        expect(fitSyllables({ ...input, events }, lyricNotes, engine).events.map((e) => [e.type, e.time])).toEqual([
            [EventType.NoteOff, 0],
            [EventType.NoteOn, 0],
            [EventType.SetTargetFrequency, 0.25],
            [EventType.NoteOff, 0.5],
            [EventType.NoteOn, 0.5],
            [EventType.NoteOff, 1],
        ]);
    });

    it("sings a pronunciation the user wrote, a syllable at a time", () => {
        const { input, lyricNotes } = sung("la mee");
        const typed = { ...input, lyrics: "/hEloU/ /@/" };
        expect(fitSyllables(typed, lyricNotes, engine).lyrics).toBe("/hE.loU/ /@/");
    });

    it("joins up the pronunciation of a word in another language", () => {
        const { input, lyricNotes } = sung("a-b-heaven");
        const pronounced = { ...input, lyrics: "/Sa/ /lOm/ heaven" };
        expect(fitSyllables(pronounced, lyricNotes, engine).lyrics).toBe("/SA.lAm.hE.v@n/");
    });

    it("sings the lyrics as they are when they don't line up with the notes", () => {
        const { input, lyricNotes } = sung("sta-tion mee");
        const typed = { ...input, lyrics: "station mee" };
        expect(fitSyllables(typed, lyricNotes, engine)).toBe(typed);
        expect(fitSyllables(input, lyricNotes.slice(1), engine)).toBe(input);
    });
});
