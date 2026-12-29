import fs from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { readScore } from "../components/App/readScore";
import { barStartSeconds } from "./bars";

const sample = fs.readFileSync(resolve(__dirname, "../../public/samples/satb-short.musicxml"), "utf8");

/** A one-part score: a pickup bar numbered 0 (one beat), then bars 1 and 2 in 4/4, at 60 beats a minute. */
const PICKUP = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list>
  <part id="P1">
    <measure number="0" implicit="yes">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
      <direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>60</per-minute></metronome></direction-type><sound tempo="60"/></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><lyric><text>la</text></lyric></note>
    </measure>
    <measure number="1">
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><lyric><text>la</text></lyric></note>
    </measure>
    <measure number="2">
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><lyric><text>la</text></lyric></note>
    </measure>
  </part>
</score-partwise>`;

const read = (text: string) => {
    const result = readScore("score.musicxml", text);
    if ("error" in result) throw new Error(result.error);
    return result.parts;
};

describe("barStartSeconds", () => {
    it("finds the time a bar starts from the bar number printed in the score", () => {
        const parts = read(sample);
        // 4/4 at 120 beats a minute: two seconds a bar.
        expect(barStartSeconds(sample, parts, 1)).toBe(0);
        expect(barStartSeconds(sample, parts, 3)).toBeCloseTo(4);
    });

    it("counts a pickup bar by its own number, so bar 1 is the first full bar", () => {
        const parts = read(PICKUP);
        expect(barStartSeconds(PICKUP, parts, 0)).toBe(0);
        expect(barStartSeconds(PICKUP, parts, 1)).toBeCloseTo(1);
        expect(barStartSeconds(PICKUP, parts, 2)).toBeCloseTo(5);
    });

    it("goes to a bar's first time in a score with repeats, and finds the bars after them", () => {
        const repeated = PICKUP.replace(
            '<measure number="2">',
            '<measure number="2"><barline location="right"><repeat direction="backward"/></barline>'
        ).replace("</part>", PICKUP.match(/<measure number="1">[^]*?<\/measure>/)![0].replace("1", "3") + "</part>");
        const parts = read(repeated);
        // Bars 0, 1 and 2 (9 s), again (18 s), then bar 3.
        expect(barStartSeconds(repeated, parts, 2)).toBeCloseTo(5);
        expect(barStartSeconds(repeated, parts, 3)).toBeCloseTo(18);
    });

    it("says which bars the score has when the number isn't one of them", () => {
        const parts = read(PICKUP);
        expect(() => barStartSeconds(PICKUP, parts, 9)).toThrow(
            "The score has no bar 9. Its bars are numbered 0 to 2."
        );
    });
});
