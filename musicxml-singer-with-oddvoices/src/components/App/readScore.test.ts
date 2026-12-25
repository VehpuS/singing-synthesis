import { describe, expect, it, vi } from "vitest";

import { hasEditedLyrics, lyricsWords, readScore, withEditedLyrics, withLyricsLanguage } from "./readScore";

import SATB_SHORT from "../../../e2e/fixtures/satb-short.musicxml?raw";
import TWO_VERSES from "../../../e2e/fixtures/two-verses.musicxml?raw";
import NOT_MUSICXML from "../../../e2e/fixtures/not-musicxml.xml?raw";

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
        expect(hasEditedLyrics(withEditedLyrics(soprano, soprano.generatedLyrics, { 0: "es" }))).toBe(true);
    });

    it("sings an English score in English (sinsy-languages 5.1)", () => {
        const result = readScore("satb-short.musicxml", SATB_SHORT);
        if (!("parts" in result)) throw new Error("expected parts");
        expect(result.parts.map((part) => part.lyricsLanguage)).toEqual(["en", "en", "en", "en"]);
        expect(result.lyricsLanguage).toBe("en");
    });

    it("sings a score in the language its lyrics name, or else the one their letters are written in", () => {
        const spanish = readScore("es.musicxml", SATB_SHORT.replace(/<text>/g, '<text xml:lang="es">'));
        const hebrew = readScore("he.musicxml", SATB_SHORT.replace(/<text>[^<]*<\/text>/g, "<text>לָה</text>"));
        if (!("parts" in spanish) || !("parts" in hebrew)) throw new Error("expected parts");
        expect(spanish.parts[0].lyricsLanguage).toBe("es");
        expect(spanish.parts[0].uscore.split("\n")[0]).toBe("voice es");
        expect(hebrew.parts.map((part) => part.lyricsLanguage)).toEqual(["he", "he", "he", "he"]);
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

        const spanish = withLyricsLanguage(soprano, "es");
        expect(spanish.lyricsLanguage).toBe("es");
        expect(spanish.lyricsLanguageOverride).toBeUndefined();
        expect(spanish.uscore.split("\n")[0]).toBe("voice es");
        expect(spanish.sinsyScoreLyrics?.split(" ")).toHaveLength(soprano.sinsySyllableCount);
        expect(spanish.output).toEqual(soprano.output);
        // The same notes, sung in Spanish.
        const notes = (uscore: string) => uscore.split("\n").filter((line) => line.startsWith("note ")).length;
        expect(notes(spanish.uscore)).toBe(notes(soprano.uscore));

        // A part's own language is kept as its override; back in English it sings as read.
        expect(withLyricsLanguage(soprano, "de", "de").lyricsLanguageOverride).toBe("de");
        expect(withLyricsLanguage(spanish, "en")).toEqual({ ...soprano, lyricsLanguageOverride: undefined });

        // Edited lyrics stay edited in the new language.
        const edited = withEditedLyrics(soprano, "zed zed");
        const editedSpanish = withLyricsLanguage(edited, "es");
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
        expect(mixed.lyricsLanguage).toBe("en");
        const soprano = mixed.parts[0];
        const voices = (uscore: string) => uscore.split("\n").filter((line) => line.startsWith("voice "));
        expect(voices(soprano.uscore).slice(0, 5)).toEqual([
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
        const german = withLyricsLanguage(soprano, "de", "de");
        expect(new Set(voices(german.uscore))).toEqual(new Set(["voice de", "voice he", "voice la"]));
        expect(german.uscore).not.toMatch(/^voice en$/m);
    });

    it("lists the words of the lyrics with their languages, and sings a word in the language chosen for it (5.5)", () => {
        const mixed = readScore(
            "mixed.musicxml",
            SATB_SHORT.replace(/<text>/g, '<text xml:lang="en">').replace(
                /<text xml:lang="en">song<\/text>/g,
                "<text>שִׁיר</text>"
            )
        );
        if (!("parts" in mixed)) throw new Error("expected parts");
        const soprano = mixed.parts[0];
        const count = soprano.sinsySyllableCount;

        // The score's own lyrics, as Edit lyrics shows them: one entry for each syllable sung.
        const scoreWords = lyricsWords(soprano, soprano.sinsyScoreLyrics!);
        expect(scoreWords.flatMap((word) => word.syllables)).toEqual([...Array(count).keys()]);
        const hebrew = scoreWords.find((word) => word.text === "שִׁיר")!;
        expect(hebrew).toMatchObject({ language: "he", automatic: "he", chosen: false });

        // Sung in English instead, as chosen: no Hebrew voice is left.
        const english = withEditedLyrics(soprano, soprano.sinsyScoreLyrics!, { [hebrew.syllables[0]]: "en" });
        expect(english.uscore).not.toMatch(/^voice he$/m);
        expect(english.wordLanguageOverrides).toEqual({ [hebrew.syllables[0]]: "en" });
        expect(lyricsWords(english, english.sinsyScoreLyrics!, english.wordLanguageOverrides)).toContainEqual({
            text: "שִׁיר",
            syllables: hebrew.syllables,
            language: "en",
            automatic: "he",
            chosen: true,
        });

        // Edited lyrics: a word is what spaces separate, its syllables what hyphens separate.
        const lyrics = ["ol-der", ...Array(count - 2).fill("la")].join(" ");
        expect(lyricsWords(soprano, lyrics).slice(0, 2)).toEqual([
            { text: "ol-der", syllables: [0, 1], language: "en", automatic: "en", chosen: false },
            { text: "la", syllables: [2], language: "en", automatic: "en", chosen: false },
        ]);
        const spanish = withEditedLyrics(soprano, lyrics, { 0: "es", 1: "es" });
        expect(spanish.uscore).toMatch(/^voice en\nvoice es\nnote \d+ ol .*\nnote \d+ der .*\nvoice en$/m);

        // The choice stays when the part's language changes and when the lyrics change again.
        expect(withLyricsLanguage(spanish, "de", "de").wordLanguageOverrides).toEqual({ 0: "es", 1: "es" });
        expect(withEditedLyrics(spanish, lyrics.replace("ol-der", "ca-sa")).uscore).toMatch(/^voice es\nnote \d+ ca /m);
        // A choice for a syllable the part doesn't sing is dropped; restoring with no choices clears them.
        expect(withEditedLyrics(soprano, lyrics, { [count + 3]: "es" }).wordLanguageOverrides).toBeUndefined();
        expect(withEditedLyrics(spanish, soprano.sinsyScoreLyrics!, {}).wordLanguageOverrides).toBeUndefined();
    });

    it("says when a file is not a MusicXML score", () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(readScore("notes.xml", NOT_MUSICXML)).toEqual({
            error: "“notes.xml” is not a MusicXML score this app can read.",
        });
    });
});
