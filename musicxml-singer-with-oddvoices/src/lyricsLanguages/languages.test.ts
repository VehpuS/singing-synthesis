import { describe, expect, it } from "vitest";

import {
    type LanguageChange,
    type LyricsLanguages,
    type PlacedSyllable,
    type ScoreShape,
    type Target,
    choicesInside,
    choose,
    clearChoices,
    languagesOf,
} from ".";

const SOPRANO = { part: 0 };
const ALTO = { part: 1 };
const SCORE: ScoreShape = { parts: [SOPRANO, ALTO], verses: [1, 2] };
const SPANISH: LyricsLanguages = { song: { language: "es", guessed: false }, changes: [] };
const LATIN_SCRIPT = { script: "latin" };

const bars = (from: number, to = from): Target => ({ place: { kind: "bars", from, to } });
const words = (from: [number, number], to = from): Target => ({
    place: { kind: "words", from: { bar: from[0], at: from[1] }, to: { bar: to[0], at: to[1] } },
});
const part = (parts?: LanguageChange["parts"]): Target => ({ place: { kind: "part" }, parts });

const using = (...choices: Array<[Target, string]>) =>
    choices.reduce((languages, [target, language]) => choose(languages, target, language, SCORE), SPANISH);

/** One syllable a quarter note, `perBar` to a bar. */
const sung = (texts: string[], { perBar = 2, verse = 1 } = {}): PlacedSyllable[] =>
    texts.map((text, i) => ({
        text: text.replace(/^-/, ""),
        bar: Math.floor(i / perBar),
        at: i % perBar,
        verse,
        continuesWord: text.startsWith("-"),
    }));
const EIGHT = sung(["la", "la", "la", "la", "la", "la", "la", "la"]);

const heard = (languages: LyricsLanguages, syllables = EIGHT, ref = SOPRANO, context = LATIN_SCRIPT) =>
    languagesOf(syllables, ref, languages, context).map(({ language }) => language);
const listed = ({ changes }: LyricsLanguages) =>
    changes.map(({ language, place, parts, verse }) => [
        language,
        place.kind === "bars" ? [place.from, place.to] : place.kind,
        ...(parts ? [parts.map((ref) => ref.part)] : []),
        ...(verse ? [`verse ${verse}`] : []),
    ]);

describe("which language a word is sung in", () => {
    it("is the song's, except where a change says otherwise", () => {
        expect(heard(SPANISH)).toEqual(Array(8).fill("es"));
        expect(heard(using([bars(1, 2), "de"]))).toEqual(["es", "es", "de", "de", "de", "de", "es", "es"]);
    });

    it("goes by the smallest place, whichever was chosen last", () => {
        const languages = using([words([1, 1]), "en"], [bars(1), "de"], [part([SOPRANO]), "la"]);
        expect(heard(languages)).toEqual(["la", "la", "de", "en", "la", "la", "la", "la"]);
        expect(heard(languages, EIGHT, ALTO)).toEqual(["es", "es", "de", "en", "es", "es", "es", "es"]);
    });

    it("puts named parts before every part, and a verse before every verse", () => {
        const languages = using(
            [{ ...bars(0), parts: [ALTO] }, "it"],
            [{ ...bars(0), verse: 2 }, "fr"],
            [bars(0), "de"]
        );
        // The last choice is for everything that the others are for, so it takes their place.
        expect(listed(languages)).toEqual([["de", [0, 0]]]);
        const other = using([bars(0), "de"], [{ ...bars(0), parts: [ALTO] }, "it"], [{ ...bars(0), verse: 2 }, "fr"]);
        const first = (verse: number, ref: typeof ALTO) => heard(other, sung(["la"], { verse }), ref)[0];
        expect([first(1, SOPRANO), first(2, SOPRANO), first(1, ALTO), first(2, ALTO)]).toEqual([
            "de",
            "fr",
            "it",
            "it",
        ]);
    });

    it("doesn't split a word that goes over a bar line", () => {
        const syllables = sung(["ma", "ña", "-na", "mar"], { perBar: 2 });
        syllables[1].text = "ma";
        expect(heard(using([bars(1), "de"]), syllables)).toEqual(["es", "es", "es", "de"]);
    });

    it("sings another alphabet in its own language, unless the word itself was chosen", () => {
        const mixed = sung(["canta", "שלום", "canta", "canta"]);
        expect(heard(using([bars(0), "de"]), mixed)).toEqual(["de", "he", "es", "es"]);
        expect(heard(using([words([0, 1]), "yi"]), mixed)).toEqual(["es", "yi", "es", "es"]);
    });

    it("sings bars in Latin letters in the language chosen, in a score in another alphabet", () => {
        const hebrew: LyricsLanguages = { song: { language: "he", guessed: true }, changes: [] };
        const syllables = sung(["שלום", "שלום", "amor", "mio", "שלום", "שלום"]);
        const inHebrew = { script: "hebrew" };
        expect(heard(hebrew, syllables, SOPRANO, inHebrew)).toEqual(["he", "he", "en", "en", "he", "he"]);
        expect(heard(choose(hebrew, bars(1), "es", SCORE), syllables, SOPRANO, inHebrew)).toEqual([
            "he",
            "he",
            "es",
            "es",
            "he",
            "he",
        ]);
    });

    it("knows a voice of a part from the part's other voices", () => {
        const languages = using([{ ...bars(0), parts: [{ part: 0, voice: 2 }] }, "de"]);
        const inVoice = (voice: number) => languagesOf(EIGHT, { part: 0, voice }, languages, LATIN_SCRIPT)[0].language;
        expect([inVoice(1), inVoice(2)]).toEqual(["es", "de"]);
    });
});

describe("choosing", () => {
    it("the whole song sets its language and keeps the changes", () => {
        const languages = using([bars(1), "de"], [part(), "fr"]);
        expect(languages.song).toEqual({ language: "fr", guessed: false });
        expect(listed(languages)).toEqual([["de", [1, 1]]]);
        // Naming every part is the same.
        expect(choose(SPANISH, part([SOPRANO, ALTO]), "it", SCORE).song.language).toBe("it");
    });

    it("bars inside others leaves the rest of those as they were", () => {
        expect(listed(using([bars(0, 7), "de"], [bars(2, 3), "la"]))).toEqual([
            ["de", [0, 1]],
            ["la", [2, 3]],
            ["de", [4, 7]],
        ]);
    });

    it("the bars beside alike ones makes them one", () => {
        expect(listed(using([bars(0, 1), "de"], [bars(4, 5), "de"], [bars(2, 3), "de"]))).toEqual([["de", [0, 5]]]);
        expect(listed(using([bars(0), "de"], [{ ...bars(1), parts: [ALTO] }, "de"]))).toHaveLength(2);
    });

    it("bars keeps the words chosen inside, and says which", () => {
        const languages = using([words([1, 0]), "en"], [words([5, 0]), "en"]);
        expect(choicesInside(languages, bars(0, 3), "de", SCORE)).toEqual([languages.changes[0]]);
        expect(choicesInside(languages, bars(0, 3), "en", SCORE)).toEqual([]);
        expect(choicesInside(languages, { ...bars(0, 3), parts: [ALTO] }, "de", SCORE)).toEqual([]);
        expect(heard(choose(languages, bars(0, 3), "de", SCORE)).slice(0, 4)).toEqual(["de", "de", "en", "de"]);
    });
});

describe("taking choices away", () => {
    it("takes them, and smaller ones inside, out of the place alone", () => {
        const languages = using([bars(0, 5), "de"], [words([2, 0]), "en"], [words([5, 0]), "en"]);
        expect(listed(clearChoices(languages, bars(1, 3), SCORE))).toEqual([
            ["de", [0, 0]],
            ["de", [4, 5]],
            ["en", "words"],
        ]);
        expect(clearChoices(languages, part(), SCORE).changes).toEqual([]);
    });

    it("for one part or verse leaves the others theirs", () => {
        const languages = using([bars(0, 3), "de"]);
        const forSoprano = clearChoices(languages, { ...bars(1), parts: [SOPRANO] }, SCORE);
        expect(heard(forSoprano).slice(0, 6)).toEqual(["de", "de", "es", "es", "de", "de"]);
        expect(heard(forSoprano, EIGHT, ALTO)).toEqual(Array(8).fill("de"));
        const forVerse = clearChoices(languages, { ...bars(1), parts: [SOPRANO], verse: 1 }, SCORE);
        expect(heard(forVerse).slice(0, 6)).toEqual(["de", "de", "es", "es", "de", "de"]);
        const secondVerse = EIGHT.map((syllable) => ({ ...syllable, verse: 2 }));
        expect(heard(forVerse, secondVerse)).toEqual(Array(8).fill("de"));
        expect(heard(forVerse, EIGHT, ALTO)).toEqual(Array(8).fill("de"));
    });

    it("leaves larger choices as they are", () => {
        const languages = using([bars(0, 3), "de"]);
        expect(clearChoices(languages, words([1, 0]), SCORE)).toEqual(languages);
    });
});
