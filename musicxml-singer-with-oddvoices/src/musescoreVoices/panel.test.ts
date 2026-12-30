import { beforeEach, describe, expect, it } from "vitest";

import { BarMoves, newPlaces } from "./barMoves";
import { LanguagesPanel, type PanelScore } from "./panel";

const BAR = 4 * 480;
const HALF = 960;

type Syllable = PanelScore["lines"][number]["syllables"][number];

/** Two half notes a bar, a syllable each; one that ends with "-" goes on in the next. */
const verse = (number: number, text: string): Syllable[] =>
    text
        .split(" ")
        .map((syllable, i) => [i * HALF, number, syllable.endsWith("-") ? 1 : 0, syllable.replace(/-$/, "")]);

/** Eight bars for two singers, with drums between them that have no words. */
const SCORE: PanelScore = {
    bars: Array.from({ length: 8 }, (_, i) => ({ number: String(i + 1), start: i * BAR })),
    end: 8 * BAR,
    parts: [
        { index: 0, name: "Soprano" },
        { index: 2, name: "Bass" },
    ],
    lines: [
        { part: 0, syllables: verse(1, "Sing we now a can- ta to the light of day my love is near and far") },
        { part: 2, syllables: verse(1, "Sing we now a can- ta to the bells of day my love so near") },
    ],
};
const bars = (from: number, to: number, parts = [0, 1, 2]) =>
    ({ kind: "range", from: (from - 1) * BAR, to: to * BAR, parts }) as const;

describe("the Lyrics languages panel in MuseScore", () => {
    let panel: LanguagesPanel;
    beforeEach(() => {
        panel = new LanguagesPanel();
        panel.read(SCORE, "");
    });
    const kept = (saved: string) => JSON.parse(saved);
    const selected = () => panel.view().selected!;
    const changes = () => panel.view().changes.map(({ language, where }) => `${language}: ${where}`);

    it("starts with the guessed language and nothing selected", () => {
        expect(panel.view()).toEqual({
            song: "English (Great Britain)",
            isGuessed: true,
            changes: [],
            message: "",
            canChangeInside: false,
            canUndo: false,
        });
    });

    it("sings the bars that are selected in another language, in the parts they are selected in", () => {
        panel.select(bars(5, 6));
        expect(selected()).toMatchObject({
            title: "Bars 5 to 6",
            parts: [{ label: "All parts" }],
            verses: [],
            canClear: false,
        });
        expect(kept(panel.sing("de"))).toEqual({ version: 1, changes: [{ language: "de", bars: [4, 5] }] });
        expect(panel.view().message).toBe("Bars 5 to 6: German.");
        expect(changes()).toEqual(["German: Bars 5 to 6 · All parts"]);

        panel.select(bars(7, 7, [2]));
        expect(selected().parts.map(({ label }) => label)).toEqual(["Bass only", "All parts"]);
        expect(selected().languages.map(({ name }) => name)).toEqual(["English (Great Britain)", "German"]);
        expect(kept(panel.sing("de")).changes[1]).toEqual({
            language: "de",
            bars: [6, 6],
            parts: [{ part: 2, name: "Bass" }],
        });
    });

    it("takes a click on any syllable for its word, and offers the other parts that have it there", () => {
        // "ta" of "can-ta".
        panel.select({ kind: "items", items: [{ part: 0, tick: 5 * HALF, verse: 1 }] });
        expect(selected()).toMatchObject({
            title: "“canta”, bar 3",
            parts: [
                { value: "these", label: "Soprano only" },
                { value: "all", label: "Same words in every part" },
            ],
        });
        expect(kept(panel.sing("es")).changes).toEqual([
            {
                language: "es",
                words: [
                    [2, 0],
                    [2, 0],
                ],
                parts: [{ part: 0, name: "Soprano" }],
            },
        ]);
        expect(changes()).toEqual(["Spanish (Spain): “canta”, bar 3 · Soprano"]);
        panel.choosePartsFor("all");
        expect(kept(panel.sing("es")).changes).toEqual([
            {
                language: "es",
                words: [
                    [2, 0],
                    [2, 0],
                ],
            },
        ]);

        // "light" and "bells" differ.
        panel.select({ kind: "items", items: [{ part: 0, tick: 8 * HALF }] });
        expect(selected()).toMatchObject({ title: "“light”, bar 5", parts: [{ label: "Soprano only" }] });
    });

    it("takes a stretch that isn't whole bars for the words in it", () => {
        panel.select({ kind: "range", from: 11 * HALF, to: 13 * HALF, parts: [0] });
        expect(selected().title).toBe("“my love”, bars 6 to 7");
    });

    it("sings a whole part, or the whole song", () => {
        panel.select(bars(1, 8, [2]));
        expect(selected().title).toBe("Whole part");
        expect(kept(panel.sing("he")).changes).toEqual([{ language: "he", parts: [{ part: 2, name: "Bass" }] }]);
        panel.choosePartsFor("all");
        expect(selected().title).toBe("Whole song");
        expect(kept(panel.sing("es")).song).toBe("es");
        expect(panel.view()).toMatchObject({ song: "Spanish (Spain)", isGuessed: false, canChangeInside: false });
        expect(kept(panel.singSongIn("fr")).song).toBe("fr");
    });

    it("keeps smaller choices inside, unless told to change them too", () => {
        panel.select({ kind: "items", items: [{ part: 0, tick: 8 * HALF }] });
        panel.sing("de");
        panel.select(bars(5, 6));
        panel.sing("es");
        expect(panel.view()).toMatchObject({
            message: "Bars 5 to 6: Spanish (Spain). One choice inside keeps its language.",
            canChangeInside: true,
        });
        panel.changeInside();
        expect(changes()).toEqual(["Spanish (Spain): Bars 5 to 6 · All parts"]);
    });

    it("takes choices away, and goes back a step at a time to nothing kept", () => {
        panel.select(bars(5, 6));
        panel.sing("de");
        expect(selected().canClear).toBe(true);
        expect(panel.automatic()).toBe("");
        panel.sing("de");
        expect(panel.remove(0)).toBe("");
        expect(panel.view().message).toBe("German removed from Bars 5 to 6.");
        expect(kept(panel.undo()).changes).toHaveLength(1);
        panel.undo();
        panel.undo();
        expect(panel.undo()).toBe("");
        expect(panel.view().canUndo).toBe(false);
    });

    it("follows what the score keeps, and forgets its steps back when that changed elsewhere", () => {
        panel.select(bars(5, 6));
        const saved = panel.sing("de");
        panel.read(SCORE, saved);
        expect(panel.view().canUndo).toBe(true);
        panel.read(SCORE, saved.replace("[4,5]", "[0,1]"));
        expect(panel.view().canUndo).toBe(false);
        expect(changes()).toEqual(["German: Bars 1 to 2 · All parts"]);
    });

    it("says where a change is, to select it in the score", () => {
        panel.select(bars(7, 8, [2]));
        panel.sing("de");
        panel.select({ kind: "items", items: [{ part: 0, tick: 4 * HALF }] });
        panel.sing("es");
        expect(panel.placeOfChange(0)).toEqual({ from: 4 * HALF, to: 6 * HALF, parts: [0] });
        expect(panel.placeOfChange(1)).toEqual({ from: 6 * BAR, to: undefined, parts: [2] });
        expect(panel.placeOfChange(9)).toBeUndefined();
    });

    it("chooses for the verse of a word, or for both", () => {
        const lines = [{ part: 0, syllables: [...verse(1, "one two"), ...verse(2, "uno dos")] }];
        panel.read({ ...SCORE, lines }, "");
        panel.select({ kind: "items", items: [{ part: 0, tick: HALF, verse: 2 }] });
        expect(selected()).toMatchObject({
            title: "“dos”, bar 1",
            verses: [{ label: "Verse 2 only" }, { label: "Both verses" }],
        });
        expect(kept(panel.sing("es")).changes[0]).toMatchObject({ verse: 2 });
        expect(changes()).toEqual(["Spanish (Spain): “dos”, bar 1 · Soprano · Verse 2"]);
    });

    it("has nothing to choose where nothing is sung", () => {
        panel.select({ kind: "items", items: [{ part: 1, tick: 0 }] });
        expect(panel.view().selected).toBeUndefined();
        panel.select({ kind: "range", from: 0, to: BAR, parts: [1] });
        expect(panel.view().selected).toBeUndefined();
        expect(panel.sing("de")).toBe("");
    });
});

describe("the languages when bars are added or taken out", () => {
    const saved = JSON.stringify({ version: 1, changes: [{ language: "de", bars: [4, 5] }] });
    const score = ["a", "b", "c", "d", "e", "f", "g"];

    it("finds each bar's new place", () => {
        const places = newPlaces(score, ["a", "b", "x", "c", "d", "e", "f", "g"]);
        expect([0, 1, 2, 6].map(places)).toEqual([0, 1, 3, 7]);
        const taken = newPlaces(score, ["a", "b", "f", "g"]);
        expect([1, 2, 4, 5].map(taken)).toEqual([1, undefined, undefined, 2]);
        // Bars alike, such as rests: some of them are gone.
        expect([0, 1, 2, 3].map(newPlaces(["r", "r", "r", "z"], ["r", "z"]))).toEqual([0, undefined, undefined, 1]);
    });

    it("moves choices along with their bars, and back with MuseScore's Undo", () => {
        const moves = new BarMoves();
        expect(moves.follow(score, saved, ["Voice"])).toBeUndefined();
        const moved = moves.follow(["n", "m", ...score], saved, ["Voice"])!;
        expect(JSON.parse(moved).changes[0].bars).toEqual([6, 7]);
        // Taken out with its bars, and there again once they are.
        const gone = moves.follow(["n", "m", "a", "b", "c", "d", "g"], moved, ["Voice"]);
        expect(gone).toBe("");
        expect(moves.follow(["n", "m", ...score], gone!, ["Voice"])).toBe(moved);
    });

    it("leaves them where bars only have other notes, and in another score", () => {
        const moves = new BarMoves();
        moves.follow(score, saved, ["Voice"]);
        expect(moves.follow(["x", ...score.slice(1)], saved, ["Voice"])).toBeUndefined();
        moves.forget();
        expect(moves.follow(["n", ...score], saved, ["Voice"])).toBeUndefined();
    });
});
