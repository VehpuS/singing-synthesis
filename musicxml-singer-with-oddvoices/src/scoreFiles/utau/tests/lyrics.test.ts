import { describe, expect, it, vi } from "vitest";
import { songToMusicXml } from "..";
import { singableNotes } from "../lyrics";
import type { SongNote } from "../song";
import { inARow, partsOf, songOf, startsOf } from "./smallSongs";

vi.spyOn(console, "log").mockImplementation(() => {});

const QUARTER = 480;
const track = (notes: SongNote[], language?: string) => ({ name: "Voice", notes, language });
const quarters = (...lyrics: string[]) => inARow(...lyrics.map((lyric): [number, string] => [QUARTER, lyric]));
/** What each note sings, "_" for one that holds the syllable before. */
const sung = (language: string | undefined, ...lyrics: string[]) =>
    singableNotes(track(quarters(...lyrics), language))
        .map(({ syllable }) => syllable?.text ?? "_")
        .join(" ");
const syllables = (language: string | undefined, ...lyrics: string[]) =>
    singableNotes(track(quarters(...lyrics), language)).flatMap(({ syllable }) => syllable ?? []);

describe("lyrics as OpenUtau and UTAU write them", () => {
    it("drops the phoneme hint after a word", () => {
        expect(sung("en", "love [l ah v]", "me[m iy]")).toBe("love me");
        expect(sung("en", "[l ah]", "")).toBe("ah ah");
        expect(sung("ja", "[k a]", "か")).toBe("あ か");
    });

    it("sings the syllable of a pair of sounds, and holds over a pure transition", () => {
        expect(sung("ja", "- か", "a か", "a k", "か", "n せ")).toBe("か か _ か せ");
        expect(sung(undefined, "- ka", "a shi", "i t", "ta")).toBe("か し _ た");
        expect(sung("ja", "か", "a R", "さ", "a -")).toBe("か _ さ _");
        // In English a second word is a word.
        expect(sung("en", "oh my", "+")).toBe("oh my");
        expect(sung(undefined, "oh my", "+", "love")).toBe("oh my love");
        expect(sung(undefined, "ka", "a ky", "kya")).toBe("か _ きゃ");
    });

    it("holds over the marks for a held note, or a note with no syllable of its own", () => {
        expect(sung("en", "love", "-", "+~", "+*", "ー", "...")).toBe("love _ _ _ _ _");
    });

    it("sings a held note on its own when there is nothing before it to hold", () => {
        expect(sung("en", "-", "+", "love")).toBe("ah _ love");
        const afterRest = inARow([QUARTER, "love"], [QUARTER], [QUARTER, "-"], [QUARTER, "-"]);
        expect(singableNotes(track(afterRest)).map((note) => note.syllable?.text)).toEqual(["love", "ah", undefined]);
    });
});

describe("Japanese", () => {
    it("is written in kana when it came in Latin letters", () => {
        expect(syllables("ja", "sa", "ku", "ra")).toEqual(
            ["さ", "く", "ら"].map((text) => ({ text, syllabic: "single", language: "ja" }))
        );
    });

    it("is found by its syllables when the file names no language", () => {
        expect(sung(undefined, "sa", "ku", "ra", "-", "n")).toBe("さ く らん _ _");
        expect(sung(undefined, "do", "you", "see", "me")).toBe("do you see me");
        expect(sung("en", "do", "me", "a")).toBe("do me a");
    });

    it("sings ん with the syllable before it, on the notes of both", () => {
        const notes = singableNotes(track(quarters("shi", "n", "ka"), "ja"));
        expect(notes.map((note) => note.syllable?.text)).toEqual(["しん", undefined, "か"]);
        expect(notes.map((note) => note.start)).toEqual([0, 480, 960]);
        // After a rest there is none to join.
        const apart = inARow([QUARTER, "し"], [QUARTER], [QUARTER, "ん"]);
        expect(singableNotes(track(apart, "ja")).map((note) => note.syllable?.text)).toEqual(["し", "ん"]);
    });
});

describe("other languages", () => {
    it("tags Chinese in Latin letters as pinyin, and in characters as Chinese", () => {
        expect(syllables("zh", "ni", "好").map(({ text, language }) => [text, language])).toEqual([
            ["ni", "cmn-Latn-pinyin"],
            ["好", "zh"],
        ]);
    });

    it("holds a word over its + notes, since only English is split", () => {
        expect(sung("ru", "дорога", "+", "+")).toBe("дорога _ _");
        expect(sung("es", "corazón", "+")).toBe("corazón _");
    });
});

describe("English words over several notes", () => {
    it("gives each + note the next syllable", () => {
        expect(syllables("en", "beautiful", "+", "+", "day")).toEqual([
            { text: "beau", syllabic: "begin", language: "en" },
            { text: "ti", syllabic: "middle", language: "en" },
            { text: "ful", syllabic: "end", language: "en" },
            { text: "day", syllabic: "single", language: "en" },
        ]);
    });

    it("holds the last syllable over the + notes left, and any syllable over a held one", () => {
        expect(sung("en", "summer", "+", "+", "+")).toBe("sum mer _ _");
        expect(sung("en", "summer", "+~", "+", "-")).toBe("sum _ mer _");
        expect(sung("en", "love", "+", "+")).toBe("love _ _");
    });

    it("divides the last note between the syllables left over", () => {
        const notes = singableNotes(track(inARow([480, "beautiful", 60], [240, "+", 64], [480, "day", 67]), "en"));
        expect(notes.map((n) => [n.start, n.length, n.pitch, n.syllable?.text])).toEqual([
            [0, 480, 60, "beau"],
            [480, 120, 64, "ti"],
            [600, 120, 64, "ful"],
            [720, 480, 67, "day"],
        ]);
    });

    it("divides a note evenly, and never into nothing", () => {
        const lengths = (length: number, word: string) =>
            singableNotes(track(inARow([length, word]), "en")).map((note) => note.length);
        expect(lengths(480, "beautiful")).toEqual([160, 160, 160]);
        expect(lengths(120, "imagination")).toEqual([20, 30, 20, 30, 20]);
        expect(lengths(12, "beautiful")).toEqual([4, 4, 4]);
        expect(lengths(2, "beautiful")).toEqual([1, 1]);
    });

    it("splits the words and hyphened syllables of one lyric over its notes too", () => {
        expect(sung("en", "in the", "+")).toBe("in the");
        expect(sung("en", "la-la", "+")).toBe("la la");
        expect(syllables("en", "never you", "+").map(({ syllabic }) => syllabic)).toEqual(["begin", "end", "single"]);
    });

    it("reads Latin letters of no stated language as English", () => {
        expect(sung(undefined, "summer", "+", "love")).toBe("sum mer love");
    });
});

/** Everything above in turn, and lyrics nobody expects. */
const TRACKS: Array<[language: string | undefined, lyrics: string]> = [
    ["en", "-|+|beautiful|+|day|summer|+~|+|+|love [l ah v]|-|in the|imagination|[ah]|+|didn't"],
    [undefined, "- ka|a shi|i t|ta|n|-|sa|ku|ra|n|n"],
    ["ja", "きみ|が|ん|- か|a か|a k|ー|kya|愛"],
    ["zh", "ni|hao|-|世|+|界"],
    ["ru", "дорога|+|+|в|Прекрасное"],
    ["en", "!|?|...|12|é|愛|🎵|<b>|&|'|you,|\"summer\"|rock-n-roll|café society|a_b|+|*|o'er|1st"],
];

it.each(TRACKS)("sings as many notes as there are syllables, so no word is late (%s: %s)", (language, lyrics) => {
    const notes = quarters(...lyrics.split("|"));
    const [part] = partsOf(songToMusicXml(songOf([], { tracks: [track(notes, language)] })));
    const starts = singableNotes(track(notes, language)).flatMap((n) => (n.syllable ? [n.start / 960] : []));
    expect(startsOf(part)).toHaveLength(starts.length);
    startsOf(part).forEach((start, i) => expect(start).toBeCloseTo(starts[i]));
    // Neither engine is given two syllables for one note.
    expect(part.output.lyrics.split(" ")).toHaveLength(starts.length);
    expect(part.sinsySyllableCount).toBe(starts.length);
});
