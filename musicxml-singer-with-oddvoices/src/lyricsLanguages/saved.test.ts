import { describe, expect, it } from "vitest";

import type { LyricsLanguages } from ".";
import { moveBars, readSavedLanguages, savedLanguages } from "./saved";

const NAMES = ["Soprano", "Alto"];
const LANGUAGES: LyricsLanguages = {
    song: { language: "es", guessed: false },
    changes: [
        { language: "la", place: { kind: "part" }, parts: [{ part: 1 }] },
        { language: "de", place: { kind: "bars", from: 4, to: 5 } },
        {
            language: "en",
            place: { kind: "words", from: { bar: 6, at: 2 }, to: { bar: 7, at: 0.5 } },
            parts: [{ part: 0, voice: 1 }],
            verse: 2,
        },
    ],
};
const places = ({ changes }: LyricsLanguages) => changes.map(({ place }) => place);

describe("languages saved in a score", () => {
    it("come back as they were", () => {
        expect(readSavedLanguages(savedLanguages(LANGUAGES, NAMES), NAMES, "en")).toEqual(LANGUAGES);
    });

    it("are nothing while nothing is chosen, and leave a guessed language out", () => {
        const guessed = { song: { language: "en", guessed: true }, changes: [] };
        expect(savedLanguages(guessed, NAMES)).toBe("");
        const text = savedLanguages({ ...guessed, changes: LANGUAGES.changes }, NAMES);
        expect(readSavedLanguages(text, NAMES, "he")?.song).toEqual({ language: "he", guessed: true });
    });

    it("find a part by its name after parts were moved, and by its place after it was renamed", () => {
        const text = savedLanguages(LANGUAGES, NAMES);
        const partIn = (names: string[]) => readSavedLanguages(text, names, "en")?.changes[0]?.parts;
        expect(partIn(["Descant", "Soprano", "Alto"])).toEqual([{ part: 2 }]);
        expect(partIn(["Soprano", "Altos"])).toEqual([{ part: 1 }]);
        // The part is gone, and so is what was for it alone.
        expect(readSavedLanguages(text, ["Soprano"], "en")?.changes.map(({ language }) => language)).toEqual([
            "de",
            "en",
        ]);
    });

    it("count as none when they can't be read", () => {
        for (const text of [undefined, "", "{", "[]", "null", '{"version":2,"changes":[]}', '{"version":1}']) {
            expect(readSavedLanguages(text, NAMES, "en")).toBeUndefined();
        }
    });

    it("leave out a change that makes no sense", () => {
        const changes = [
            null,
            { language: "nowhere", bars: [0, 1] },
            { language: "constructor", bars: [0, 1] },
            { language: "de", bars: [3, 1] },
            { language: "de", bars: "all" },
            { language: "de", words: [[0, 0]] },
            {
                language: "de",
                words: [
                    [0, -1],
                    [1, 0],
                ],
            },
            { language: "de", parts: [] },
            { language: "de", bars: [0, 1], verse: "two" },
        ];
        expect(readSavedLanguages(JSON.stringify({ version: 1, song: 7, changes }), NAMES, "en")).toEqual({
            song: { language: "en", guessed: true },
            changes: [{ language: "de", place: { kind: "bars", from: 0, to: 1 } }],
        });
    });
});

describe("bars added to the score or taken out", () => {
    it("move the changes along", () => {
        const twoMoreAtTheStart = moveBars(LANGUAGES, (bar) => bar + 2, 8);
        expect(places(twoMoreAtTheStart)).toEqual([
            { kind: "part" },
            { kind: "bars", from: 6, to: 7 },
            { kind: "words", from: { bar: 8, at: 2 }, to: { bar: 9, at: 0.5 } },
        ]);
        const oneMoreInside = moveBars(LANGUAGES, (bar) => (bar >= 5 ? bar + 1 : bar), 8);
        expect(places(oneMoreInside)[1]).toEqual({ kind: "bars", from: 4, to: 6 });
    });

    it("take a change with them only when all its bars are gone", () => {
        const without = (gone: number[]) =>
            moveBars(
                LANGUAGES,
                (bar) => (gone.includes(bar) ? undefined : bar - gone.filter((b) => b < bar).length),
                8
            );
        expect(places(without([4]))[1]).toEqual({ kind: "bars", from: 4, to: 4 });
        expect(places(without([4, 5]))).toHaveLength(2);
        expect(places(without([7]))[2]).toMatchObject({ from: { bar: 6, at: 2 }, to: { bar: 6 } });
    });
});
