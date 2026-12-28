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
    singScore(readLiveScore(JSON.stringify({ name: "", bars: written, parts: [{ name: "Voice", index: 0, lines }] })))[0];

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
            { time: 0, text: "sta", isHyphened: true, language: "en" },
            { time: 1, text: "tion", isHyphened: false, language: "en" },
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

    it("finds the language of a part's words", () => {
        expect(sing(bars({}), [note(0, 0, HALF, 60, "word")]).languages).toBe("English (Great Britain)");
        expect(sing(bars({}), [note(0, 0, HALF, 60, "שָׁלוֹם")]).languages).toBe("Hebrew");
        expect(sing(bars({}), [note(0, 0, HALF, 60)]).languages, "a part without words").toBeUndefined();
    });

    // align-lyrics-languages: what was chosen in MuseScore's panel, as the score keeps it.
    describe("with languages chosen", () => {
        const languagesOf = (saved: object | string, written: LiveBar[], ...parts: LiveNote[][]) => {
            const languages = typeof saved === "string" ? saved : JSON.stringify({ version: 1, changes: [], ...saved });
            // The first part of the score is for drums, which the add-on leaves out.
            const live = { name: "", languages, bars: written, parts: parts.map((notes, i) => ({ name: `Part ${i + 1}`, index: i + 1, lines: [notes] })) };
            return singScore(readLiveScore(JSON.stringify(live)));
        };
        const heard = ({ lines }: { lines: SungLine[] }) =>
            lines.flatMap(({ syllables }) => syllables.map(({ text, language }) => `${text} ${language}`));
        const twoBars = [note(0, 0, HALF, 60, "can-"), note(0, HALF, HALF, 62, "ta"), note(1, 0, HALF, 64, "now")];

        it("sings bars in their language, in the parts they are for", () => {
            const [first, second] = languagesOf(
                { changes: [{ language: "es", bars: [0, 0], parts: [{ part: 2, name: "Part 2" }] }] },
                bars({}, {}),
                twoBars,
                twoBars
            );
            expect(heard(first)).toEqual(["can en", "ta en", "now en"]);
            expect(heard(second)).toEqual(["can es", "ta es", "now en"]);
            expect(second.languages).toBe("English (Great Britain), with 1 change");
        });

        it("sings a word by where it starts, each time a repeat comes to it, and a verse's own", () => {
            const [part] = languagesOf(
                { song: "de", changes: [{ language: "es", words: [[0, 0], [0, 0]], verse: 2 }] },
                bars({ forward: true }, { times: 2 }),
                [note(0, 0, HALF, 60, "one-", "can-"), note(0, HALF, HALF, 62, "ly", "ta"), note(1, 0, HALF, 64, "now", "ya")]
            );
            expect(heard(part)).toEqual(["one de", "ly de", "now de", "can es", "ta es", "ya de"]);
        });

        it("guesses where nothing that can be read was chosen", () => {
            const [part] = languagesOf("{", bars({}, {}), twoBars);
            expect(heard(part)).toEqual(["can en", "ta en", "now en"]);
        });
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

    it("is sung in the languages it was saved with", () => {
        const saved = JSON.stringify({ version: 1, changes: [{ language: "es", words: [[0, 2], [0, 2]] }] });
        const withLanguages = mscx.replace("<Division>", `<metaTag name="scoreSingerLanguages">${saved}</metaTag><Division>`);
        const [part] = singScore(readSavedScore(withLanguages));
        expect(part.lines[0].syllables.map(({ language }) => language)).toEqual(["en", "es"]);
    });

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
                "part\tAlto\tEnglish (Great Britain)",
                "line",
                "note\t0\t2000000\t60\t0",
                "note\t2000000\t2000000\t60\t0",
                "syllable\t0\t0\tone\ten",
                "syllable\t2000000\t0\ttwo\ten",
            ].join("\n")
        );
    });
});
