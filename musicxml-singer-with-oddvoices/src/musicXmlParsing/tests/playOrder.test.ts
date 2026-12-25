import { describe, expect, it } from "vitest";

import { readPlayOrder, type VerseChoice } from "../playOrder";
import { parseXmlText } from "../xmlHelpers";

// The order a score's measures are sung in (openspec/changes/sing-repeats-and-verses, tasks 1.1 and 1.2).

/** A measure: `verses` lyrics on its one note, between what `start` and `end` put at its barlines. */
interface TestMeasure {
    verses?: number;
    start?: string;
    end?: string;
}
const FORWARD = '<barline location="left"><repeat direction="forward"/></barline>';
const backward = (times?: number) =>
    `<barline location="right"><repeat direction="backward"${times ? ` times="${times}"` : ""}/></barline>`;
const ending = (numbers: string, repeat = false) => ({
    start: `<barline location="left"><ending number="${numbers}" type="start"/></barline>`,
    end: `<barline location="right"><ending number="${numbers}" type="${repeat ? "stop" : "discontinue"}"/>${
        repeat ? '<repeat direction="backward"/>' : ""
    }</barline>`,
});
const sound = (attribute: string) => `<direction><sound ${attribute}/></direction>`;

const parse = (measures: TestMeasure[]) =>
    parseXmlText(`<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
<part-list><score-part id="P1"><part-name>Soprano</part-name></score-part></part-list>
<part id="P1">${measures
        .map(
            ({ verses = 1, start = "", end = "" }, i) => `<measure number="${i + 1}">${start}
<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice>${Array.from(
                { length: verses },
                (_, v) => `<lyric number="${v + 1}"><text>la</text></lyric>`
            ).join("")}</note>${end}</measure>`
        )
        .join("\n")}</part>
</score-partwise>`);

/** The order as text: "1 2 1:2" is measures 1 and 2, then measure 1 with verse 2. */
const order = (measures: TestMeasure[], choice?: VerseChoice) =>
    readPlayOrder(parse(measures), choice)
        .measures.map(({ measureIdx, verse }) => `${measureIdx + 1}${verse > 1 ? `:${verse}` : ""}`)
        .join(" ");

describe("readPlayOrder", () => {
    it("sings a score with no repeats straight through", () => {
        expect(order([{}, {}, {}])).toBe("1 2 3");
        expect(readPlayOrder(parse([{}, {}])).choices).toEqual([]);
    });

    it("goes back to the forward repeat, or to the start without one", () => {
        expect(order([{}, { start: FORWARD }, { end: backward() }, {}])).toBe("1 2 3 2:2 3:2 4");
        expect(order([{}, { end: backward() }, {}])).toBe("1 2 1:2 2:2 3");
    });

    it("repeats each passage on its own", () => {
        expect(order([{ end: backward() }, { end: backward() }, {}])).toBe("1 1:2 2 2:2 3");
    });

    it("sings a passage as often as the repeat says, or else once for each verse", () => {
        expect(order([{ end: backward(3) }, {}])).toBe("1 1:2 1:3 2");
        expect(order([{ verses: 3, end: backward() }, {}])).toBe("1 1:2 1:3 2");
        expect(order([{ verses: 3, end: backward(2) }, {}])).toBe("1 1:2 2");
    });

    it("takes the first ending, then the second", () => {
        expect(order([{}, ending("1", true), ending("2"), {}])).toBe("1 2 1:2 3:2 4");
    });

    it("takes an ending for several times, and one longer than a measure", () => {
        const long = ending("1, 2", true);
        expect(order([{}, { start: long.start }, { end: long.end }, ending("3"), {}])).toBe(
            "1 2 3 1:2 2:2 3:2 1:3 4:3 5"
        );
    });

    it("follows da capo al fine, without the repeats the second time", () => {
        expect(order([{ end: backward() }, { end: sound('fine="yes"') }, { end: sound('dacapo="yes"') }])).toBe(
            "1 1:2 2 3 1:3 2:2"
        );
    });

    it("follows dal segno al coda", () => {
        expect(
            order([
                {},
                { start: sound('segno="s"') },
                { end: sound('tocoda="c"') },
                { end: sound('dalsegno="s"') },
                { start: sound('coda="c"') },
            ])
        ).toBe("1 2 3 4 2:2 3:2 5");
    });

    it("sings the last ending after a da capo", () => {
        expect(order([{}, ending("1", true), ending("2"), { end: sound('dacapo="yes"') }])).toBe(
            "1 2 1:2 3:2 4 1:3 3:2 4:2"
        );
    });

    it("ignores marks that lead nowhere, and never repeats without end", () => {
        expect(order([{ end: sound('dalsegno="s"') }, { end: sound('tocoda="c"') }])).toBe("1 2");
        expect(order([{ end: backward(1_000_000) }]).split(" ")).toHaveLength(12);
    });

    it("offers each verse, and every verse in turn, for a score with several verses and no repeats", () => {
        const hymn = [{ verses: 2 }, { verses: 2 }];
        expect(readPlayOrder(parse(hymn))).toMatchObject({ choices: [1, 2, "every"], choice: 1 });
        expect(order(hymn)).toBe("1 2");
        expect(order(hymn, 2)).toBe("1:2 2:2");
        expect(order(hymn, "every")).toBe("1 2 1:2 2:2");
    });

    it("sings every verse by the score's repeats when they are enough, or once through with one", () => {
        const song = [{ verses: 2 }, ending("1", true), ending("2"), {}];
        expect(readPlayOrder(parse(song))).toMatchObject({ choices: ["every", 1, 2], choice: "every" });
        expect(order(song)).toBe("1 2 1:2 3:2 4");
        expect(order(song, 1)).toBe("1 2 4");
        expect(order(song, 2)).toBe("1:2 3:2 4:2");
    });

    it("sings the whole score again for verses that its repeats don't reach", () => {
        const song = [{ verses: 2 }, { start: FORWARD, end: backward() }];
        expect(readPlayOrder(parse(song))).toMatchObject({ choices: ["written", "every", 1, 2], choice: "written" });
        expect(order(song)).toBe("1 2 2:2");
        expect(order(song, "every")).toBe("1 2 2:2 1:2 2:3 2:4");
    });

    it("takes the usual way for a choice the score doesn't have", () => {
        expect(readPlayOrder(parse([{ verses: 2 }]), 7).choice).toBe(1);
    });
});
