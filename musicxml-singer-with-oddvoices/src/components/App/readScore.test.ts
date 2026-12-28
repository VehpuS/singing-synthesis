import { describe, expect, it, vi } from "vitest";

import { choose, type LyricsLanguages, type Target } from "../../lyricsLanguages";
import { openMscx } from "../../scoreFiles/museScore";
import { bar, chord, lyrics, mscx, rest, sung } from "../../scoreFiles/museScore/tests/smallScores";
import {
    type ReadScore,
    type ScorePart,
    hasEditedLyrics,
    partRef,
    readScore,
    withEditedLyrics,
    withLyricsLanguages,
    wordsOfPart,
} from "./readScore";

import SATB_SHORT from "../../../e2e/fixtures/satb-short.musicxml?raw";
import TWO_VERSES from "../../../e2e/fixtures/two-verses.musicxml?raw";
import NOT_MUSICXML from "../../../e2e/fixtures/not-musicxml.xml?raw";

/** The score as read, for a test that needs its parts. */
const read = (text: string, ...verses: Array<1 | 2 | "every">): ReadScore => {
    const result = readScore("score.musicxml", text, ...verses);
    if (!("parts" in result)) throw new Error("expected parts");
    return result;
};

/** The languages with a choice made for one part. */
const chooseFor = (part: ScorePart, target: Omit<Target, "parts">, language: string): LyricsLanguages =>
    choose(part.languages, { ...target, parts: [partRef(part.splitParams)] }, language, {
        parts: [partRef(part.splitParams), { part: 99 }],
        verses: [1],
    });

const voicesIn = (uscore: string) => uscore.split("\n").filter((line) => line.startsWith("voice "));

describe("readScore", () => {
    it("splits a MusicXML score into its parts", () => {
        const result = readScore("satb-short.musicxml", SATB_SHORT);
        expect("parts" in result && result.parts.map((part) => part.splitParams.partName)).toEqual([
            "Soprano",
            "Alto",
            "Tenor",
            "Bass",
        ]);
    });

    it("makes each part's Sinsy input with its oddvoices input (sinsy-wasm-engine 3.2)", () => {
        const result = readScore("satb-short.musicxml", SATB_SHORT);
        if (!("parts" in result)) throw new Error("expected parts");
        for (const part of result.parts) {
            const lines = part.uscore.split("\n");
            expect(lines[0]).toBe("voice en");
            expect(lines.some((line) => line.startsWith("note "))).toBe(true);
            for (const line of lines.slice(1)) expect(line).toMatch(/^(rest \d+|note \d+ [a-z']+ \d+ 0 [01] 0 0 0)$/);
        }
    });

    it("gives Sinsy the syllables of edited lyrics, and the score's again when they are restored (F.8)", () => {
        const result = readScore("satb-short.musicxml", SATB_SHORT);
        if (!("parts" in result)) throw new Error("expected parts");
        const soprano = result.parts[0];
        const generated = soprano.output.lyrics;
        expect(soprano.sinsySyllableCount).toBeGreaterThan(0);

        const edited = withEditedLyrics(soprano, "zed zed zed");
        expect(edited.output.lyrics).toBe("zed zed zed");
        expect(edited.uscore).not.toBe(soprano.uscore);
        expect(edited.uscore.split("\n").find((l) => l.startsWith("note "))).toMatch(/^note \d+ zed /);
        // The part read from the score is not changed.
        expect(soprano.output.lyrics).toBe(generated);

        const restored = withEditedLyrics(edited, generated);
        expect(restored.uscore).toBe(soprano.uscore);
        expect(restored.output.lyrics).toBe(generated);
        // English parts show the oddvoices lyrics in "Edit lyrics" for both engines.
        expect(soprano.generatedLyrics).toBe(generated);
        expect(soprano.sinsyScoreLyrics).toBeUndefined();
    });

    it("sings a score's verses by its repeats, or the way that is asked for (sing-repeats-and-verses)", () => {
        const every = readScore("two-verses.musicxml", TWO_VERSES);
        if (!("parts" in every)) throw new Error("expected parts");
        expect(every.verses).toEqual({ choices: ["every", 1, 2], choice: "every" });
        expect(every.parts[0].output.lyrics).toBe("love comes home hope stays on now");
        const second = readScore("two-verses.musicxml", TWO_VERSES, 2);
        if (!("parts" in second)) throw new Error("expected parts");
        expect(second.verses?.choice).toBe(2);
        expect(second.parts[0].output.lyrics).toBe("hope stays on now");
        const one = readScore("satb-short.musicxml", SATB_SHORT);
        expect("verses" in one).toBe(false);
    });

    it("tells lyrics the user edited from the score's own", () => {
        const result = readScore("satb-short.musicxml", SATB_SHORT);
        if (!("parts" in result)) throw new Error("expected parts");
        const [soprano] = result.parts;
        expect(hasEditedLyrics(soprano)).toBe(false);
        expect(hasEditedLyrics(withEditedLyrics(soprano, "zed zed"))).toBe(true);
        // A language isn't a change to the words.
        expect(hasEditedLyrics(withLyricsLanguages(soprano, chooseFor(soprano, { place: { kind: "part" } }, "es")))).toBe(
            false
        );
    });

    it("sings an English score in English (sinsy-languages 5.1)", () => {
        const result = readScore("satb-short.musicxml", SATB_SHORT);
        if (!("parts" in result)) throw new Error("expected parts");
        expect(result.languages).toEqual({ song: { language: "en", guessed: true }, changes: [] });
        expect(result.parts.map((part) => voicesIn(part.uscore))).toEqual(Array(4).fill(["voice en"]));
    });

    it("sings a score in the language its lyrics name, or else the one their letters are written in", () => {
        const spanish = readScore("es.musicxml", SATB_SHORT.replace(/<text>/g, '<text xml:lang="es">'));
        const hebrew = readScore("he.musicxml", SATB_SHORT.replace(/<text>[^<]*<\/text>/g, "<text>לָה</text>"));
        if (!("parts" in spanish) || !("parts" in hebrew)) throw new Error("expected parts");
        expect(spanish.guessedLanguage).toBe("es");
        expect(spanish.parts[0].uscore.split("\n")[0]).toBe("voice es");
        expect(hebrew.languages.song).toEqual({ language: "he", guessed: true });
        const firstNote = hebrew.parts[0].uscore.split("\n").find((line) => line.startsWith("note "));
        expect(firstNote).toMatch(/^note \d+ לָה /);
        // Edited lyrics keep the score's language.
        const edited = withEditedLyrics(hebrew.parts[0], "שָׁ לוֹם");
        expect(edited.uscore.split("\n")[0]).toBe("voice he");
        // Sung with the shin dot before the vowel, the order eSpeak reads (L.6).
        expect(edited.uscore).toMatch(/^note \d+ \u05E9\u05C1\u05B8 /m);
    });

    it("keeps a non-English part's own syllables for Edit lyrics, and restores them (sinsy-languages L.1)", () => {
        const hebrew = readScore("he.musicxml", SATB_SHORT.replace(/<text>[^<]*<\/text>/g, "<text>לָה</text>"));
        if (!("parts" in hebrew)) throw new Error("expected parts");
        const soprano = hebrew.parts[0];
        // The oddvoices lyrics keep only a to z, so they have none of the Hebrew.
        expect(soprano.generatedLyrics).not.toMatch(/\p{Script=Hebrew}/u);
        const syllables = soprano.sinsyScoreLyrics?.split(" ") ?? [];
        expect(syllables).toHaveLength(soprano.sinsySyllableCount);
        expect(new Set(syllables)).toEqual(new Set(["לָה"]));

        // Saving the score's syllables unchanged, or after an edit, gives the part back as read.
        expect(withEditedLyrics(soprano, soprano.sinsyScoreLyrics!)).toEqual(soprano);
        const edited = withEditedLyrics(soprano, "שָׁ לוֹם");
        expect(edited.output.lyrics).toBe("שָׁ לוֹם");
        expect(withEditedLyrics(edited, soprano.sinsyScoreLyrics!)).toEqual(soprano);
    });

    it("sings a part in another language, keeping its oddvoices input and its edits (sinsy-languages 5.2)", () => {
        const result = readScore("satb-short.musicxml", SATB_SHORT);
        if (!("parts" in result)) throw new Error("expected parts");
        const soprano = result.parts[0];

        const whole = { place: { kind: "part" } } as const;
        const spanish = withLyricsLanguages(soprano, chooseFor(soprano, whole, "es"));
        expect(spanish.hasChosenLanguage).toBe(true);
        expect(voicesIn(spanish.uscore)).toEqual(["voice es"]);
        expect(spanish.sinsyScoreLyrics?.split(" ")).toHaveLength(soprano.sinsySyllableCount);
        expect(spanish.output).toEqual(soprano.output);
        // The same notes, sung in Spanish.
        const notes = (uscore: string) => uscore.split("\n").filter((line) => line.startsWith("note ")).length;
        expect(notes(spanish.uscore)).toBe(notes(soprano.uscore));

        // A choice for one part leaves the others, and without it the part sings as read.
        const alto = withLyricsLanguages(result.parts[1], spanish.languages);
        expect(alto.uscore).toBe(result.parts[1].uscore);
        expect(alto.hasChosenLanguage).toBe(false);
        expect(withLyricsLanguages(spanish, result.languages)).toEqual(soprano);

        // Edited lyrics stay edited in the new language.
        const edited = withEditedLyrics(soprano, "zed zed");
        const editedSpanish = withLyricsLanguages(edited, spanish.languages);
        expect(editedSpanish.output.lyrics).toBe("zed zed");
        expect(editedSpanish.uscore.split("\n")[0]).toBe("voice es");
        expect(editedSpanish.uscore).toMatch(/^note \d+ zed /m);
    });

    it("sings a word in another writing system, or tagged with another language, in its own language (5.4)", () => {
        const mixed = readScore(
            "mixed.musicxml",
            SATB_SHORT.replace(/<text>/g, '<text xml:lang="en">')
                .replace(/<text xml:lang="en">song<\/text>/g, "<text>שִׁיר</text>")
                .replace(/<text xml:lang="en">light<\/text>/g, '<text xml:lang="la">lux</text>')
        );
        if (!("parts" in mixed)) throw new Error("expected parts");
        expect(mixed.guessedLanguage).toBe("en");
        const soprano = mixed.parts[0];
        expect(voicesIn(soprano.uscore).slice(0, 5)).toEqual([
            "voice en",
            "voice he",
            "voice en",
            "voice la",
            "voice en",
        ]);
        expect(soprano.uscore).toMatch(/^voice he\nnote \d+ \u05E9\u05C1\u05B4\u05D9\u05E8 /m);
        expect(soprano.uscore).toMatch(/^voice la\nnote \d+ lux /m);
        // Edit lyrics shows the Hebrew word, which the oddvoices lyrics leave out.
        expect(soprano.sinsyScoreLyrics?.split(" ")).toContain("שִׁיר");

        // A part's own language replaces the score's, and the Hebrew word stays Hebrew.
        const german = withLyricsLanguages(soprano, chooseFor(soprano, { place: { kind: "part" } }, "de"));
        expect(new Set(voicesIn(german.uscore))).toEqual(new Set(["voice de", "voice he", "voice la"]));
        expect(german.uscore).not.toMatch(/^voice en$/m);
    });

    it("lists the words of a part with their places and languages, and sings one in the language chosen for it (5.5)", () => {
        const mixed = read(
            SATB_SHORT.replace(/<text>/g, '<text xml:lang="en">').replace(
                /<text xml:lang="en">song<\/text>/g,
                "<text>שִׁיר</text>"
            )
        );
        const [soprano] = mixed.parts;
        const words = wordsOfPart(soprano);
        // Every syllable sung is in one word, and the places go forward.
        expect(words.flatMap(({ text }) => text.split("-"))).toHaveLength(soprano.sinsySyllableCount);
        const places = words.map(({ from }) => from.bar * 100 + from.at);
        expect(places).toEqual([...places].sort((a, b) => a - b));
        const hebrew = words.find((word) => word.text === "שִׁיר")!;
        expect(hebrew).toMatchObject({ language: "he", verse: 1 });
        expect(hebrew.change).toBeUndefined();

        // Sung in English instead, as chosen: no Hebrew voice is left, though its letters are Hebrew.
        const place = { kind: "words", from: hebrew.from, to: hebrew.to } as const;
        const english = withLyricsLanguages(soprano, chooseFor(soprano, { place }, "en"));
        expect(voicesIn(english.uscore)).toEqual(["voice en"]);
        const chosen = wordsOfPart(english).find((word) => word.text === "שִׁיר")!;
        expect(chosen).toMatchObject({ language: "en", change: { language: "en", place } });
        // The dialog can ask for the words in languages that aren't sung yet.
        expect(wordsOfPart(soprano, english.languages)).toEqual(wordsOfPart(english));
    });

    it("keeps a language with its notes when the words there are edited", () => {
        const [soprano] = read(SATB_SHORT).parts;
        const count = soprano.sinsySyllableCount;
        // Edited lyrics: a word is what spaces separate, its syllables what hyphens separate.
        const edited = withEditedLyrics(soprano, ["ol-der", ...Array(count - 2).fill("la")].join(" "));
        const [first, second] = wordsOfPart(edited);
        expect([first.text, second.text]).toEqual(["ol-der", "la"]);
        expect(first.to).not.toEqual(first.from);

        const place = { kind: "words", from: first.from, to: first.to } as const;
        const spanish = withLyricsLanguages(edited, chooseFor(edited, { place }, "es"));
        expect(spanish.uscore).toMatch(/^voice en\nvoice es\nnote \d+ ol .*\nnote \d+ der .*\nvoice en$/m);
        const again = withEditedLyrics(spanish, spanish.output.lyrics.replace("ol-der", "ca-sa"));
        expect(again.uscore).toMatch(/^voice es\nnote \d+ ca /m);
        // Restoring the lyrics leaves the languages.
        const restored = withEditedLyrics(again, soprano.generatedLyrics);
        expect(hasEditedLyrics(restored)).toBe(false);
        expect(restored.languages).toEqual(spanish.languages);
        expect(voicesIn(restored.uscore)).toContain("voice es");
    });

    // align-lyrics-languages: bars and repeats.
    it("sings the words of some bars in a language chosen for the bars", () => {
        const score = read(SATB_SHORT);
        const [soprano] = score.parts;
        const languages = choose(score.languages, { place: { kind: "bars", from: 1, to: 2 } }, "es", {
            parts: score.parts.map((part) => partRef(part.splitParams)),
            verses: [1],
        });
        for (const word of wordsOfPart(soprano, languages)) {
            expect(word.language).toBe(word.from.bar === 1 || word.from.bar === 2 ? "es" : "en");
        }
        expect(voicesIn(withLyricsLanguages(soprano, languages).uscore).slice(0, 3)).toEqual([
            "voice en",
            "voice es",
            "voice en",
        ]);
    });

    it("gives a word that is sung again in a repeat one place, and each verse its own words", () => {
        const every = read(TWO_VERSES);
        const words = wordsOfPart(every.parts[0]);
        expect(words.map(({ text, verse }) => `${text} ${verse}`)).toEqual([
            "love 1",
            "comes 1",
            "home 1",
            "hope 2",
            "stays 2",
            "on 2",
            "now 1",
        ]);
        const place = (text: string) => words.find((word) => word.text === text)!.from;
        expect(place("hope")).toEqual(place("love"));

        // A choice for one verse leaves the other.
        const spanish = chooseFor(every.parts[0], { place: { kind: "bars", from: 0, to: 0 }, verse: 2 }, "es");
        const inBar = wordsOfPart(every.parts[0], spanish).filter(({ from }) => from.bar === 0);
        expect(inBar.length).toBeGreaterThan(1);
        for (const { language, verse } of inBar) expect(language).toBe(verse === 2 ? "es" : "en");
    });

    it("knows the bars by their printed numbers", () => {
        const { bars } = read(SATB_SHORT);
        expect(bars.slice(0, 3)).toEqual(["1", "2", "3"]);
        // A pickup bar is often printed as 0.
        const pickup = SATB_SHORT.replace(/<measure number="(\d+)"/g, (_, n) => `<measure number="${Number(n) - 1}"`);
        expect(read(pickup).bars.slice(0, 2)).toEqual(["0", "1"]);
    });

    it("opens a score in the languages MuseScore saved in it, as its MusicXML has them", () => {
        const saved = JSON.stringify({
            version: 1,
            song: "de",
            changes: [{ language: "es", bars: [1, 1], parts: [{ part: 1, name: "Alto" }] }],
        }).replace(/"/g, "&quot;");
        const field = `<miscellaneous><miscellaneous-field name="scoreSingerLanguages">${saved}</miscellaneous-field></miscellaneous>`;
        const withField = SATB_SHORT.includes("</identification>")
            ? SATB_SHORT.replace("</identification>", `${field}</identification>`)
            : SATB_SHORT.replace("<part-list>", `<identification>${field}</identification><part-list>`);
        const score = read(withField);
        expect(score.guessedLanguage).toBe("en");
        expect(score.languages).toEqual({
            song: { language: "de", guessed: false },
            changes: [{ language: "es", place: { kind: "bars", from: 1, to: 1 }, parts: [{ part: 1 }] }],
        });
        const [soprano, alto] = score.parts;
        expect(voicesIn(soprano.uscore)).toEqual(["voice de"]);
        expect(voicesIn(alto.uscore)).toContain("voice es");
        expect(soprano.hasChosenLanguage).toBe(false);
        expect(alto.hasChosenLanguage).toBe(true);
    });

    it("opens a MuseScore file in the languages saved in it", () => {
        const saved = JSON.stringify({ version: 1, song: "de", changes: [{ language: "es", bars: [1, 1] }] });
        const bars = [bar(sung("la") + rest("quarter") + rest("half")), bar(chord("whole", 60, lyrics("lo")))];
        const line = { name: "Alto", staves: [bars] };
        const score = `<metaTag name="scoreSingerLanguages">${saved.replace(/"/g, "&quot;")}</metaTag>`;
        const { languages, parts } = read(openMscx(mscx([line], { score }), "a.mscx"));
        expect(languages.song).toEqual({ language: "de", guessed: false });
        expect(languages.changes).toMatchObject([{ language: "es", place: { kind: "bars", from: 1, to: 1 } }]);
        expect(voicesIn(parts[0].uscore)).toEqual(["voice de", "voice es"]);
    });

    it("says when a file is not a MusicXML score", () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(readScore("notes.xml", NOT_MUSICXML)).toEqual({
            error: "“notes.xml” is not a MusicXML score this app can read.",
        });
    });
});
