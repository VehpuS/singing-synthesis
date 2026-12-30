import { describe, expect, it } from "vitest";

import {
    TICKS_PER_SECOND,
    cleanSyllableForSinsy,
    frequencyToMidi,
    generateUscoreForSplit,
    languagesForSplit,
    lyricsToSyllables,
    scoreSyllablesForSplit,
    sungSyllablesForSplit,
    syllableCountForSplit,
    syllableForEspeak,
} from "..";
import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";
import type { MusicXmlNoteEvent } from "../../musicXmlParsing/types";

import HEBREW_POINT_RULES from "../../sinsy/scripts/he_rules-points.txt?raw";
import TEMPO_EXAMPLE from "../../../../test_music_sheets/tempo-example.xml?raw";
import LYRICS_SPANNING from "../../oddVoiceJSON/tests/lyricsSpanningMultipleNotesAndOoos.musicxml?raw";

// openspec/changes/sinsy-wasm-engine, task 3.1 and design Decision 1.

const SPLIT = { partIdx: 0, voice: 1, chordLevel: 0 };
const A4 = 440;
const B4 = 493.88;
const C4 = 261.63;

const note = (time: number, seconds: number, extra: Partial<MusicXmlNoteEvent> = {}): MusicXmlNoteEvent => ({
    time,
    eventSeconds: seconds,
    frequency: A4,
    lyrics: " la",
    lyricsChanged: true,
    partIdx: 0,
    partName: "Soprano",
    measureIdx: 0,
    voice: 1,
    chordLevel: 0,
    ...extra,
});
const rest = (time: number, seconds: number) => note(time, seconds, { isRest: true, lyrics: "", lyricsChanged: false });

const linesOf = (uscore: string) => uscore.split("\n");
const ticksOf = (uscore: string) =>
    linesOf(uscore)
        .slice(1)
        .reduce((total, line) => total + Number(line.split(" ")[1]), 0);

describe("generateUscoreForSplit", () => {
    it("writes the voice line, notes and rests at 960 ticks a second, with no newline at the end", () => {
        const uscore = generateUscoreForSplit({
            splitParams: SPLIT,
            noteEvents: [note(0, 1), rest(1, 0.5), note(1.5, 1.5, { frequency: C4, lyrics: " lo" })],
        });
        expect(uscore).toBe(
            ["voice en", "note 960 la 69 0 0 0 0 0", "rest 480", "note 1440 lo 60 0 0 0 0 0"].join("\n")
        );
        expect(uscore.endsWith("\n")).toBe(false);
    });

    it("turns a gap before or between events into a rest, so the audio stays on the score's clock", () => {
        const uscore = generateUscoreForSplit({ splitParams: SPLIT, noteEvents: [note(0.5, 1), note(2, 1)] });
        expect(linesOf(uscore)).toEqual([
            "voice en",
            "rest 480",
            "note 960 la 69 0 0 0 0 0",
            "rest 480",
            "note 960 la 69 0 0 0 0 0",
        ]);
    });

    it("merges rests that follow each other", () => {
        const uscore = generateUscoreForSplit({ splitParams: SPLIT, noteEvents: [rest(0, 1), rest(1, 1), note(2, 1)] });
        expect(linesOf(uscore)).toEqual(["voice en", "rest 1920", "note 960 la 69 0 0 0 0 0"]);
    });

    it("keeps only the split's own events, in time order", () => {
        const uscore = generateUscoreForSplit({
            splitParams: SPLIT,
            noteEvents: [
                note(1, 1, { lyrics: " two" }),
                note(0, 1, { lyrics: " one" }),
                note(0, 2, { voice: 2, lyrics: " other" }),
                note(0, 2, { chordLevel: 1, lyrics: " chord" }),
                note(0, 2, { partIdx: 1, lyrics: " part" }),
            ],
        });
        expect(
            linesOf(uscore)
                .slice(1)
                .map((l) => l.split(" ")[2])
        ).toEqual(["one", "two"]);
    });

    it("gives the spec's 12 seconds for 8 beats at 120 bpm then 8 at 60 bpm", () => {
        const events: MusicXmlNoteEvent[] = [];
        let time = 0;
        for (const seconds of [...Array(8).fill(0.5), ...Array(8).fill(1)]) {
            events.push(note(time, seconds));
            time += seconds;
        }
        expect(ticksOf(generateUscoreForSplit({ splitParams: SPLIT, noteEvents: events }))).toBe(12 * TICKS_PER_SECOND);
    });

    it("rounds against the running total, so 300 notes of a third of a second last exactly 100 seconds", () => {
        const events = Array.from({ length: 300 }, (_, i) => note(i / 3, 1 / 3));
        const uscore = generateUscoreForSplit({ splitParams: SPLIT, noteEvents: events });
        expect(ticksOf(uscore)).toBe(100 * TICKS_PER_SECOND);
        // Each note is 320 ticks; no note drifts to 319 or 321 and back.
        expect(
            new Set(
                linesOf(uscore)
                    .slice(1)
                    .map((l) => l.split(" ")[1])
            )
        ).toEqual(new Set(["320"]));
    });

    it("sings 'ah' on every note of a part with no words", () => {
        const uscore = generateUscoreForSplit({
            splitParams: SPLIT,
            noteEvents: [note(0, 1, { lyrics: "" }), note(1, 1, { lyrics: "", lyricsChanged: false, frequency: B4 })],
        });
        expect(linesOf(uscore).slice(1)).toEqual(["note 960 ah 69 0 0 0 0 0", "note 960 ah 71 0 0 0 0 0"]);
    });

    it("lower-cases syllables and drops characters Sinsy cannot read", () => {
        const uscore = generateUscoreForSplit({
            splitParams: SPLIT,
            noteEvents: [
                note(0, 1, { lyrics: " You'll," }),
                note(1, 1, { lyrics: "-Der!" }),
                note(2, 1, { lyrics: " ?!" }),
            ],
        });
        // A syllable with no letters left is sung on "ah" rather than left silent.
        expect(
            linesOf(uscore)
                .slice(1)
                .map((l) => l.split(" ")[2])
        ).toEqual(["you'll", "der", "ah"]);
    });

    it("marks staccato notes", () => {
        const uscore = generateUscoreForSplit({ splitParams: SPLIT, noteEvents: [note(0, 0.5, { isStaccato: true })] });
        expect(linesOf(uscore)[1]).toBe("note 480 la 69 0 1 0 0 0");
    });

    describe("melismas (a syllable over several notes)", () => {
        it("carries the syllable on every note, at its own pitch, marked as the melisma's start, held notes and end", () => {
            const uscore = generateUscoreForSplit({
                splitParams: SPLIT,
                noteEvents: [
                    note(0, 1, { lyrics: " Night" }),
                    note(1, 1, { lyrics: "", lyricsChanged: false, frequency: B4 }),
                    note(2, 1, { lyrics: "", lyricsChanged: false, frequency: C4 }),
                ],
            });
            expect(linesOf(uscore).slice(1)).toEqual([
                "note 960 night 69 0 0 0 1 0",
                "note 960 night 71 0 0 0 2 0",
                "note 960 night 60 0 0 0 3 0",
            ]);
        });

        it("joins a continuation on the same pitch into one longer note", () => {
            const uscore = generateUscoreForSplit({
                splitParams: SPLIT,
                noteEvents: [note(0, 1), note(1, 0.5, { lyrics: "", lyricsChanged: false })],
            });
            expect(linesOf(uscore).slice(1)).toEqual(["note 1440 la 69 0 0 0 0 0"]);
        });

        it("starts a new syllable after a rest", () => {
            const uscore = generateUscoreForSplit({
                splitParams: SPLIT,
                noteEvents: [note(0, 1), rest(1, 1), note(2, 1, { lyrics: "", lyricsChanged: false })],
            });
            expect(linesOf(uscore).slice(1)).toEqual([
                "note 960 la 69 0 0 0 0 0",
                "rest 960",
                "note 960 ah 69 0 0 0 0 0",
            ]);
        });
    });

    it("matches the parsed score's length and note starts for a score with tempo changes", () => {
        const [first] = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(TEMPO_EXAMPLE));
        const { splitParams, unparsedPartEvents } = first;
        const uscore = generateUscoreForSplit({ splitParams, noteEvents: unparsedPartEvents.noteEvents });
        const events = unparsedPartEvents.noteEvents.filter(
            (e) =>
                e.partIdx === splitParams.partIdx &&
                e.voice === splitParams.voice &&
                e.chordLevel === splitParams.chordLevel
        );
        const end = Math.max(...events.map((e) => e.time + (e.eventSeconds ?? 0)));
        expect(ticksOf(uscore)).toBe(Math.round(end * TICKS_PER_SECOND));
        expect(Math.abs(ticksOf(uscore) / TICKS_PER_SECOND - end)).toBeLessThan(0.001);
    });

    it("sings every syllable of a score with words and melismas, in order", () => {
        const [first] = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(LYRICS_SPANNING));
        const { splitParams, unparsedPartEvents } = first;
        const uscore = generateUscoreForSplit({ splitParams, noteEvents: unparsedPartEvents.noteEvents });
        for (const line of linesOf(uscore).slice(1)) {
            expect(line).toMatch(/^(rest \d+|note \d+ [a-z']+ \d+ 0 [01] 0 [0-3] 0)$/);
        }
        // The notes that start a syllable: a held note (slur 2 or 3) repeats the syllable before it.
        const sung = linesOf(uscore)
            .slice(1)
            .filter((l) => l.startsWith("note") && ["0", "1"].includes(l.split(" ")[7]))
            .map((l) => l.split(" ")[2]);
        const syllables = unparsedPartEvents.noteEvents
            .filter((e) => e.partIdx === splitParams.partIdx && e.voice === splitParams.voice)
            .filter((e) => e.chordLevel === splitParams.chordLevel && !e.isRest && e.lyricsChanged)
            .map((e) => cleanSyllableForSinsy(e.lyrics) || "ah");
        expect(syllables.length).toBeGreaterThan(5);
        // Every syllable is sung, in order, and the score has melismas.
        let next = 0;
        for (const s of sung) if (s === syllables[next]) next++;
        expect(next).toBe(syllables.length);
        // Each melisma starts with slur 1 and ends with slur 3.
        const slurs = linesOf(uscore)
            .filter((l) => l.startsWith("note"))
            .map((l) => l.split(" ")[7])
            .join("");
        expect(slurs).toMatch(/12*3/);
        expect(slurs).not.toMatch(/1(?!2*3)|(?<!12*)[23]/);
    });
});

describe("Sinsy input helpers", () => {
    it.each([
        [440, 69],
        [261.63, 60],
        [880, 81],
        [0, undefined],
        [undefined, undefined],
        [NaN, undefined],
    ])("frequencyToMidi(%s) is %s", (frequency, midi) => {
        expect(frequencyToMidi(frequency)).toBe(midi);
    });

    it.each([
        [" Héllo-", "hello"],
        ["'Tis", "tis"],
        ["don't", "don't"],
        ["...", ""],
    ])("cleanSyllableForSinsy(%j) is %j", (lyric, syllable) => {
        expect(cleanSyllableForSinsy(lyric)).toBe(syllable);
    });
});

// sinsy-wasm-engine F.8: lyrics written in "Edit lyrics" reach a part sung by Sinsy.
describe("edited lyrics", () => {
    const syllablesOf = (uscore: string) =>
        linesOf(uscore)
            .slice(1)
            .filter((l) => l.startsWith("note "))
            .map((l) => l.split(" ")[2]);
    // "Sing" over a melisma (two pitches), a rest, then "we" and "now".
    const events = [
        note(0, 1, { lyrics: " sing" }),
        note(1, 1, { lyrics: "", lyricsChanged: false, frequency: B4 }),
        rest(2, 1),
        note(3, 1, { lyrics: " we" }),
        note(4, 1, { lyrics: " now", frequency: C4 }),
    ];

    it("splits lyrics into syllables at spaces and hyphens", () => {
        expect(lyricsToSyllables("  Hal-le-lu jah\nA - men ")).toEqual(["Hal", "le", "lu", "jah", "A", "men"]);
        expect(lyricsToSyllables(" - ")).toEqual([]);
    });

    it("counts one syllable per note that starts one", () => {
        expect(syllableCountForSplit({ splitParams: SPLIT, noteEvents: events })).toBe(3);
    });

    it("counts every note of a wordless part", () => {
        const wordless = events.map((e) => ({ ...e, lyrics: "", lyricsChanged: false }));
        expect(syllableCountForSplit({ splitParams: SPLIT, noteEvents: wordless })).toBe(4);
    });

    it("sings the user's syllables in place of the score's, keeping melismas, rests and pitches", () => {
        const uscore = generateUscoreForSplit({
            splitParams: SPLIT,
            noteEvents: events,
            syllables: ["Glo", "ri-", "a"],
        });
        expect(linesOf(uscore)).toEqual([
            "voice en",
            "note 960 glo 69 0 0 0 1 0",
            "note 960 glo 71 0 0 0 3 0",
            "rest 960",
            "note 960 ri 69 0 0 0 0 0",
            "note 960 a 60 0 0 0 0 0",
        ]);
    });

    it("holds the last syllable when the lyrics are short", () => {
        const uscore = generateUscoreForSplit({ splitParams: SPLIT, noteEvents: events, syllables: ["day"] });
        expect(syllablesOf(uscore)).toEqual(["day", "day", "day", "day"]);
        // "day" starts a melisma that a rest ends; after the rest the last two notes hold it.
        expect(linesOf(uscore).filter((l) => l.startsWith("note")).map((l) => l.split(" ")[7])).toEqual([
            "1",
            "3",
            "2",
            "3",
        ]);
        expect(ticksOf(uscore)).toBe(5 * TICKS_PER_SECOND);
    });

    it("leaves out syllables beyond the part's last", () => {
        const uscore = generateUscoreForSplit({
            splitParams: SPLIT,
            noteEvents: events,
            syllables: ["one", "two", "three", "four"],
        });
        expect(syllablesOf(uscore)).toEqual(["one", "one", "two", "three"]);
    });

    it("gives a wordless part one syllable per note", () => {
        const wordless = events.map((e) => ({ ...e, lyrics: "", lyricsChanged: false }));
        const uscore = generateUscoreForSplit({
            splitParams: SPLIT,
            noteEvents: wordless,
            syllables: ["a", "b", "c", "d"],
        });
        expect(syllablesOf(uscore)).toEqual(["a", "b", "c", "d"]);
    });

    it("sings ah when the lyrics have no syllables", () => {
        expect(syllablesOf(generateUscoreForSplit({ splitParams: SPLIT, noteEvents: events, syllables: [] }))).toEqual([
            "ah",
            "ah",
            "ah",
            "ah",
        ]);
    });
});

// sinsy-languages tasks 4.1 and 4.2: lyrics in any language.
describe("lyrics in other languages", () => {
    const sung = (language: string, syllables: string[], extra: Partial<MusicXmlNoteEvent>[] = []) =>
        generateUscoreForSplit({
            splitParams: SPLIT,
            noteEvents: syllables.map((lyrics, i) => note(i, 1, { lyrics, ...extra[i] })),
            language,
        });

    it("lists the score's own syllables as sung, one per syllable, and none for a wordless part (L.1)", () => {
        const params = (lyrics: (string | undefined)[]) => ({
            splitParams: SPLIT,
            noteEvents: lyrics.map((l, i) => note(i, 1, { lyrics: l, lyricsChanged: l !== undefined })),
            language: "he",
        });
        const hebrew = params([" שָׁ", " לוֹם", undefined]);
        expect(scoreSyllablesForSplit(hebrew)).toEqual(["שָׁ", "לוֹם"]);
        expect(scoreSyllablesForSplit(hebrew)).toHaveLength(syllableCountForSplit(hebrew));
        // Saving them as lyrics sings the same as the score.
        expect(generateUscoreForSplit({ ...hebrew, syllables: lyricsToSyllables("שָׁ לוֹם") })).toBe(
            generateUscoreForSplit(hebrew)
        );
        expect(scoreSyllablesForSplit(params([undefined, undefined]))).toEqual([]);
    });

    it("names the language on the voice line", () => {
        expect(linesOf(sung("he", [" שָׁ"]))[0]).toBe("voice he");
        expect(linesOf(sung("cmn", [" 你"]))[0]).toBe("voice cmn");
        expect(linesOf(generateUscoreForSplit({ splitParams: SPLIT, noteEvents: [note(0, 1)] }))[0]).toBe("voice en");
    });

    it.each([
        ["he", " שָׁ", "שָׁ"],
        ["he", "לוֹם-", "לוֹם"],
        ["es", " Can", "can"],
        ["es", " ción", "ción"],
        ["de", " Grü", "grü"],
        ["vi", " bạn", "bạn"],
        ["ru", " Пе", "пе"],
        ["ja", " さ", "さ"],
        ["cmn", " 你", "你"],
        ["ar", " يا", "يا"],
        ["hi", " वन्", "वन्"],
        ["el", " Κα", "κα"],
        ["en", " Grü", "gru"],
        ["en", " שָׁ", ""],
    ])("in %s, %j is sung as %j", (language, lyrics, syllable) => {
        expect(cleanSyllableForSinsy(lyrics, language)).toBe(syllable);
    });

    it("keeps the same letters whichever way the accents were typed", () => {
        expect(cleanSyllableForSinsy(" cio\u0301n", "es")).toBe("ción");
    });

    it("holds a melisma on the syllable itself in every language, its last note marked to close it", () => {
        const held = (language: string, syllable: string) =>
            linesOf(sung(language, [syllable, ""], [{}, { lyricsChanged: false, frequency: B4 }]))[2]
                .split(" ")
                .filter((_, i) => i === 2 || i === 7)
                .join(" ");
        expect(held("es", " can")).toBe("can 3");
        expect(held("vi", " bạn")).toBe("bạn 3");
        expect(held("ru", " сня")).toBe("сня 3");
        expect(held("de", " Grün")).toBe("grün 3");
        expect(held("ja", " さ")).toBe("さ 3");
        expect(held("cmn", " 好")).toBe("好 3");
        expect(held("he", " לוֹם")).toBe("לוֹם 3");
        expect(held("en", " night")).toBe("night 3");
    });
});

describe("words in another language (sinsy-languages 5.4)", () => {
    const params = (language: string, lyrics: string[], extra: Partial<MusicXmlNoteEvent>[] = []) => ({
        splitParams: SPLIT,
        noteEvents: lyrics.map((l, i) => note(i, 1, { lyrics: l, ...extra[i] })),
        language,
    });

    it("switches the voice before a word in another writing system and back after it", () => {
        const english = params("en", [" sing", " שָׁ", " לוֹם", " a", " men"]);
        expect(linesOf(generateUscoreForSplit(english)).map((l) => l.split(" ").slice(0, 3).join(" "))).toEqual([
            "voice en",
            "note 960 sing",
            "voice he",
            "note 960 \u05E9\u05C1\u05B8", // שָׁ, shin dot before the vowel (L.6)
            "note 960 לוֹם",
            "voice en",
            "note 960 a",
            "note 960 men",
        ]);
        expect(languagesForSplit(english)).toEqual(["en", "he"]);
    });

    it("sings Latin letters in English inside a score in another writing system", () => {
        const hebrew = params("he", [" שָׁ", " לוֹם", " Ha", " le", " lu", " jah"]);
        // Even where the part's own lyrics are mostly Latin letters, Hebrew is known to be written in Hebrew.
        const lines = linesOf(generateUscoreForSplit(hebrew));
        expect(lines[0]).toBe("voice he");
        expect(lines[3]).toBe("voice en");
        expect(lines[4]).toContain(" ha ");
    });

    it("keeps the chosen language for the writing system most of the lyrics use", () => {
        // A Spanish choice for a Latin-script score: Latin words stay Spanish, Russian words are Russian.
        const spanish = params("es", [" can", " ción", " пе", " sí"]);
        expect(languagesForSplit(spanish)).toEqual(["es", "ru"]);
        // A language with no single known writing system goes by what most of the lyrics use: the score's for the
        // score's language, the part's own for a part's language.
        const ukrainian = params("uk", [" пі", " сня", " la"]);
        expect(languagesForSplit(ukrainian)).toEqual(["uk", "en"]);
        expect(languagesForSplit({ ...params("uk", [" la", " la"]), context: { script: "cyrillic" } })).toEqual(["en"]);
        expect(languagesForSplit(params("uk", [" la", " la"]))).toEqual(["uk"]);
    });

    it("sings a word the score tags with another language in that language", () => {
        const tagged = params("en", [" Ky", " ri", " e"], [{ lyricsLang: "el" }, { lyricsLang: "el" }, {}]);
        expect(languagesForSplit(tagged)).toEqual(["el", "en"]);
        // A tag most of the lyrics carry gives way to the language chosen for the score.
        expect(languagesForSplit({ ...tagged, language: "de", context: { script: "latin", xmlLang: "el" } })).toEqual([
            "de",
        ]);
    });

    it("holds a melisma in the held word's own language", () => {
        const uscore = generateUscoreForSplit(
            params("en", [" sing", " לוֹם", ""], [{}, {}, { lyricsChanged: false, frequency: B4 }])
        );
        expect(linesOf(uscore).slice(2)).toEqual([
            "voice he",
            "note 960 לוֹם 69 0 0 0 1 0",
            "note 960 לוֹם 71 0 0 0 3 0",
        ]);
    });

    it("gives each edited syllable its own language too", () => {
        const uscore = generateUscoreForSplit({ ...params("en", [" a", " b"]), syllables: ["hi", "שָׁ"] });
        expect(linesOf(uscore).map((l) => l.split(" ").slice(0, 3).join(" "))).toEqual([
            "voice en",
            "note 960 hi",
            "voice he",
            "note 960 \u05E9\u05C1\u05B8", // שָׁ, shin dot before the vowel (L.6)
        ]);
    });
});

describe("a word's language chosen by hand (sinsy-languages 5.5)", () => {
    const params = (lyrics: string[], extra: Partial<MusicXmlNoteEvent>[] = []) => ({
        splitParams: SPLIT,
        noteEvents: lyrics.map((l, i) => note(i, 1, { lyrics: l, ...extra[i] })),
        language: "en",
    });
    const heads = (uscore: string) => linesOf(uscore).map((l) => l.split(" ").slice(0, 3).join(" "));

    it("sings a score's syllable in the language chosen for it, cleaned for that language", () => {
        const uscore = generateUscoreForSplit({
            ...params([" sing", " señ", " or"]),
            wordLanguages: { 1: "es", 2: "es" },
        });
        expect(heads(uscore)).toEqual(["voice en", "note 960 sing", "voice es", "note 960 señ", "note 960 or"]);
    });

    it("wins over the word's own language, and a choice of the lyrics' language undoes a guess", () => {
        // A Hebrew word sung in English, as the user chose.
        const uscore = generateUscoreForSplit({ ...params([" sing", " שָׁ", " lom"]), wordLanguages: { 1: "en" } });
        expect(linesOf(uscore).filter((l) => l.startsWith("voice"))).toEqual(["voice en"]);
    });

    it("applies to edited syllables by their place, and to a melisma held on them", () => {
        const uscore = generateUscoreForSplit({
            ...params([" a", " b", ""], [{}, {}, { lyricsChanged: false, frequency: B4 }]),
            syllables: ["hi", "can"],
            wordLanguages: { 1: "es" },
        });
        expect(heads(uscore)).toEqual(["voice en", "note 960 hi", "voice es", "note 960 can", "note 960 can"]);
    });

    it("lists each syllable sung, as written, with its language and the one it gets by itself", () => {
        const score = params([" sing", " שָׁ", ""], [{}, {}, { lyricsChanged: false, frequency: B4 }]);
        const sung = sungSyllablesForSplit({ ...score, wordLanguages: { 0: "de" } });
        expect(sung.map((syllable) => ({ ...syllable, note: undefined }))).toEqual([
            { index: 0, text: " sing", language: "de", automatic: "en" },
            { index: 1, text: " שָׁ", language: "he", automatic: "he" },
        ]);
        // Each comes with the note that starts it, for its place in the score.
        expect(sung.map(({ note }) => note)).toEqual(score.noteEvents.slice(0, 2));
        // Edited lyrics: only the syllables sung, so none past the last note that starts one.
        const edited = sungSyllablesForSplit({ ...params([" a", " b"]), syllables: ["hi", "there", "you"] });
        expect(edited.map((syllable) => ({ ...syllable, note: undefined }))).toEqual([
            { index: 0, text: "hi", language: "en", automatic: "en" },
            { index: 1, text: "there", language: "en", automatic: "en" },
        ]);
        // A wordless part has no words to choose a language for.
        expect(sungSyllablesForSplit(params(["", ""]))).toEqual([]);
    });
});

describe("Hebrew points in the order eSpeak reads them (sinsy-languages L.6)", () => {
    const codes = (text: string) => [...text].map((c) => c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0"));

    it("puts a letter's shin or sin dot first and its dagesh next, before its vowel point", () => {
        expect(codes(syllableForEspeak("שָׁ"))).toEqual(["05E9", "05C1", "05B8"]);
        expect(codes(syllableForEspeak("בֹּ"))).toEqual(["05D1", "05BC", "05B9"]);
        expect(codes(syllableForEspeak("יִשְׂ"))).toEqual(["05D9", "05B4", "05E9", "05C2", "05B0"]);
        // A shin with a dagesh and a vowel: the dot, then the dagesh, then the vowel.
        expect(codes(syllableForEspeak("שַּׁ"))).toEqual(["05E9", "05C1", "05BC", "05B7"]);
    });

    it("leaves unpointed Hebrew and other writing systems as they are", () => {
        for (const text of ["שלום", "sing", "Straße", "привет", "こんにちは", "你好", "مرحبا", "Ελλάδα", "नमस्ते"]) {
            expect(syllableForEspeak(text)).toBe(text);
        }
    });

    it("sings the reordered syllable but lists it as written", () => {
        const params = {
            splitParams: SPLIT,
            noteEvents: [" שָׁ", " בֹּ"].map((l, i) => note(i, 1, { lyrics: l })),
            language: "he",
        };
        const notes = generateUscoreForSplit(params)
            .split("\n")
            .filter((line) => line.startsWith("note "))
            .map((line) => codes(line.split(" ")[2]));
        expect(notes).toEqual([
            ["05E9", "05C1", "05B8"],
            ["05D1", "05BC", "05B9"],
        ]);
        expect(scoreSyllablesForSplit(params)).toEqual(["שָׁ", "בֹּ"]);
    });

    it("gives the Hebrew dictionary a rule for every point, so a point left over is read and not spelled out", () => {
        const marks = [...HEBREW_POINT_RULES.matchAll(/^\.group (\S)$/gmu)].map((match) => codes(match[1])[0]);
        // Shva to qubuts, dagesh, meteg, shin and sin dots, qamats qatan.
        const expected = [
            ..."\u05B0\u05B1\u05B2\u05B3\u05B4\u05B5\u05B6\u05B7\u05B8\u05B9\u05BA\u05BB\u05BC\u05BD\u05C1\u05C2\u05C7",
        ];
        expect(marks).toEqual(expected.map((mark) => codes(mark)[0]));
    });
});
