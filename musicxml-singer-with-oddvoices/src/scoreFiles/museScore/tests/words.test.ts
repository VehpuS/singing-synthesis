import { describe, expect, it } from "vitest";

import { readScore } from "../../../components/App/readScore";
import { partsOf } from "../../utau/tests/smallSongs";
import { bar, chord, lyrics, measureOf, oneVoice, rest, sung, textsOf } from "./smallScores";

const syllable = (text: string, syllabic: string) => lyrics(text, `<syllabic>${syllabic}</syllabic>`);
const quarter = (inside: string) => chord("quarter", 60, inside);

describe("the words of a MuseScore score", () => {
    it("keep their syllables", () => {
        const xml = oneVoice(
            bar(
                quarter(syllable("ce", "begin")) +
                    quarter(syllable("le", "middle")) +
                    quarter(syllable("brate", "end")) +
                    sung("it")
            )
        );
        expect(textsOf(measureOf(xml, 1), "syllabic")).toEqual(["begin", "middle", "end", "single"]);
        expect(partsOf(xml)[0].generatedLyrics).toBe("ce le brate it");
    });

    it("keep every verse under its number, whatever order the file has them in", () => {
        const verses = lyrics("three", "<no>2</no>") + lyrics("one") + lyrics("two", "<no>1</no>");
        const measure = measureOf(oneVoice(bar(quarter(verses) + rest("quarter") + rest("half"))), 1);
        expect(textsOf(measure, "text")).toEqual(["one", "two", "three"]);
        const numbers = Array.from(measure.getElementsByTagName("lyric"), (lyric) => lyric.getAttribute("number"));
        expect(numbers).toEqual(["1", "2", "3"]);
    });

    it("keep the line that holds a syllable over more notes", () => {
        const held = quarter(lyrics("ah", "<ticks>480</ticks><ticks_f>1/4</ticks_f>")) + chord("quarter", 62);
        const measure = measureOf(oneVoice(bar(held + sung("now") + rest("quarter"))), 1);
        const extended = Array.from(measure.getElementsByTagName("lyric"), (lyric) => !!lyric.querySelector("extend"));
        expect(extended).toEqual([true, false]);
    });

    it("keep Hebrew with its vowel points, as the score's language", () => {
        const words = ["שָׁ", "לוֹם", "עֲ", "לֵי"];
        const read = readScore("shalom.musicxml", oneVoice(bar(words.map((word) => sung(word)).join(""))));
        if ("error" in read) throw new Error(read.error);
        expect(textsOf(measureOf(oneVoice(bar(words.map((word) => sung(word)).join(""))), 1), "text")).toEqual(words);
        expect(read.guessedLanguage).toMatch(/^he/);
    });

    it("lose their fonts and styles, and keep the joins between syllables", () => {
        const measure = measureOf(
            oneVoice(
                bar(
                    quarter(lyrics('<font face="Edwin"/><b>pe</b><sym>lyricsElision</sym>à')) +
                        quarter(lyrics("ro‿i")) +
                        quarter(lyrics("re\uE551au")) +
                        quarter(lyrics("salt &amp; <i>sea</i>\n"))
                )
            ),
            1
        );
        expect(textsOf(measure, "text")).toEqual(["pe‿à", "ro‿i", "re‿au", "salt & sea"]);
    });

    it("leave out a lyric with nothing in it", () => {
        const measure = measureOf(oneVoice(bar(quarter(lyrics(" ")) + sung("la") + rest("half"))), 1);
        expect(textsOf(measure, "text")).toEqual(["la"]);
    });
});
