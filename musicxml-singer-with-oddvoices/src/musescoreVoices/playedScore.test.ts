import { describe, expect, it, vi } from "vitest";

import { type LiveBar, type LiveNote, readLiveScore } from "./liveScore";
import { asText, type SungLine, singScore } from "./playedScore";
import { readSavedScore } from "./savedScore";
import { parseXml } from "./xmlDocument";

// As in the plugin, which has no browser to read XML with.
vi.stubGlobal(
    "DOMParser",
    class {
        parseFromString = parseXml;
    }
);

const QUARTER = 480;
const HALF = 960;

/** Bars of 4/4 at 120 beats a minute as MuseScore's clock has them, one after the other. */
const bars = (...marks: Array<Partial<LiveBar>>): LiveBar[] =>
    marks.map((mark, i) => ({ length: 4 * QUARTER, clock: [[0, i * 2000, 2]], end: (i + 1) * 2000, ...mark }));

const note = (bar: number, at: number, length: number, pitch: number, ...verses: string[]): LiveNote => [
    bar,
    at,
    length,
    [[pitch, 0]],
    0,
    verses.map((text, i) => [i + 1, text.endsWith("-") ? 1 : 0, text.replace(/-$/, "")]),
];

const sing = (written: LiveBar[], ...lines: LiveNote[][]) =>
    singScore(readLiveScore(JSON.stringify({ name: "", bars: written, parts: [{ name: "Voice", lines }] })))[0];

const words = ({ syllables }: SungLine) => syllables.map(({ time, text }) => `${time} ${text}`);
const times = ({ notes }: SungLine) => notes.map(({ start, seconds, pitch }) => [start, seconds, pitch]);

describe("the open score, as the add-on writes it", () => {
    it("sings each note at its time, with its syllable", () => {
        const [line] = sing(bars({}, {}), [note(0, 0, HALF, 60, "sta-"), note(0, HALF, HALF, 62, "tion"), note(1, 0, HALF, 64)]).lines;
        expect(times(line)).toEqual([
            [0, 1, 60],
            [1, 1, 62],
            [2, 1, 64],
        ]);
        expect(line.syllables).toEqual([
            { time: 0, text: "sta", isHyphened: true },
            { time: 1, text: "tion", isHyphened: false },
        ]);
    });

    it("follows MuseScore's clock through a slower half bar", () => {
        const slowing = bars({ clock: [[0, 0, 2], [HALF, 1000, 1]], end: 3000 });
        const [line] = sing(slowing, [note(0, 0, HALF, 60), note(0, HALF, QUARTER, 62), note(0, 3 * QUARTER, QUARTER, 64)]).lines;
        expect(times(line)).toEqual([
            [0, 1, 60],
            [1, 1, 62],
            [2, 1, 64],
        ]);
    });

    it("sings a repeat with its second verse, and the endings in turn", () => {
        const repeated = bars({ forward: true }, { endingStart: [1], endingStop: true, times: 2 }, { endingStart: [2], endingStop: true });
        const [line] = sing(repeated, [
            note(0, 0, HALF, 60, "one", "two"),
            note(1, 0, HALF, 62, "first"),
            note(2, 0, HALF, 64, "last"),
        ]).lines;
        expect(words(line)).toEqual(["0 one", "2 first", "4 two", "6 last"]);
    });

    it("goes back to the start for D.C. al Fine", () => {
        const [line] = sing(bars({ signs: ["fine"] }, { signs: ["daCapo"] }), [note(0, 0, HALF, 60, "home"), note(1, 0, HALF, 62, "away")]).lines;
        expect(words(line)).toEqual(["0 home", "2 away", "4 home"]);
    });

    it("sings tied notes as one", () => {
        const tied = note(0, HALF, HALF, 60, "long");
        tied[3] = [[60, 1]];
        const [line] = sing(bars({}, {}), [tied, note(1, 0, HALF, 60)]).lines;
        expect(times(line)).toEqual([[1, 2, 60]]);
    });

    it("gives a part the voice for its range, and its words' language", () => {
        expect(sing(bars({}), [note(0, 0, HALF, 72, "high")]).voice).toBe("air");
        expect(sing(bars({}), [note(0, 0, HALF, 57, "mid")]).voice).toBe("cicada");
        expect(sing(bars({}), [note(0, 0, HALF, 45, "low")]).voice).toBe("quake");
        expect(sing(bars({}), [note(0, 0, HALF, 60, "שָׁלוֹם")]).language).toBe("he");
    });

    it("leaves out voices without notes", () => {
        expect(sing(bars({}), [note(0, 0, HALF, 60)], [], []).lines).toHaveLength(1);
    });
});

describe("a saved score", () => {
    const chord = (duration: string, pitch: number, text: string) =>
        `<Chord><durationType>${duration}</durationType><Lyrics><text>${text}</text></Lyrics><Note><pitch>${pitch}</pitch><tpc>14</tpc></Note></Chord>`;
    const mscx = `<?xml version="1.0"?><museScore version="4.70"><Score><Division>480</Division>
        <Part id="1"><Staff><StaffType group="pitched"/></Staff><trackName>Alto</trackName><Instrument id="alto"><longName>Alto</longName></Instrument></Part>
        <Staff id="1"><Measure><voice><TimeSig><sigN>4</sigN><sigD>4</sigD></TimeSig><Tempo><tempo>1</tempo></Tempo>
        ${chord("half", 60, "one")}${chord("half", 60, "two")}</voice></Measure></Staff></Score></museScore>`;

    it("is sung at its tempo", () => {
        const [part] = singScore(readSavedScore(mscx));
        expect(part.name).toBe("Alto");
        expect(times(part.lines[0])).toEqual([
            [0, 2, 60],
            [2, 2, 60],
        ]);
        expect(words(part.lines[0])).toEqual(["0 one", "2 two"]);
    });

    it("goes to the plugin as lines with tabs", () => {
        expect(asText("A\tname", singScore(readSavedScore(mscx)))).toBe(
            [
                "score\tA name",
                "part\tAlto\tcicada\ten\tlatin",
                "line",
                "note\t0\t2000000\t60\t0",
                "note\t2000000\t2000000\t60\t0",
                "syllable\t0\t0\tone",
                "syllable\t2000000\t0\ttwo",
            ].join("\n")
        );
    });
});
