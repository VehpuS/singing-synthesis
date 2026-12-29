import { describe, expect, it } from "vitest";

import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";
import { musicXMLToEvents } from "..";
import { C4, G4, note, readMeasures, scoreText } from "./smallScores";

// Repeats sung in full, each time with its own verse (openspec/changes/sing-repeats-and-verses, task 1.3). The order of
// the measures itself is tested in musicXmlParsing/tests/playOrder.test.ts.

const FORWARD = '<barline location="left"><repeat direction="forward"/></barline>';
const BACKWARD = '<barline location="right"><repeat direction="backward"/></barline>';
const endingStart = (n: number) => `<barline location="left"><ending number="${n}" type="start"/></barline>`;
const FIRST_ENDING_STOP =
    '<barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>';
const SECOND_ENDING_STOP = '<barline location="right"><ending number="2" type="discontinue"/></barline>';
const tempo = (bpm: number) => `<direction><sound tempo="${bpm}"/></direction>`;

/** A note that only the second verse has a word for. */
const secondVerse = (step: string, text: string) =>
    note(step).replace("</note>", `<lyric number="2"><text>${text}</text></lyric></note>`);

describe("a repeated passage", () => {
    it("is sung again, with its second verse, on both engines", () => {
        const [part] = readMeasures([note("C", "one", "two"), note("G", "day", "nights"), BACKWARD], [note("C", "end")]);
        expect(part.lyrics).toBe("one day two nights end");
        expect(part.pitches).toEqual([
            [0, C4],
            [0.5, G4],
            [1, C4],
            [1.5, G4],
            [2, C4],
        ]);
        expect(part.uscore.map((line) => line.split(" ")[2])).toEqual(["one", "day", "two", "nights", "end"]);
    });

    it("sings its words again when it has one verse", () => {
        const [part] = readMeasures([FORWARD, note("C", "la"), note("G", "lo"), BACKWARD]);
        expect(part.lyrics).toBe("la lo la lo");
    });

    it("takes each ending's own words", () => {
        const [part] = readMeasures(
            [note("C", "sing", "play")],
            [endingStart(1), note("G", "on"), FIRST_ENDING_STOP],
            [endingStart(2), secondVerse("G", "out"), SECOND_ENDING_STOP],
            [note("C", "now")]
        );
        expect(part.lyrics).toBe("sing on play out now");
    });

    it("sings a refrain, written once under the first verse, after every verse", () => {
        const [part] = readMeasures([note("C", "one", "two")], [note("G", "la"), BACKWARD]);
        expect(part.lyrics).toBe("one la two la");
    });

    it("holds a word where only this time's verse has no new one", () => {
        const [part] = readMeasures([note("C", "a", "the"), note("G", "way"), note("C", "home", "end"), BACKWARD]);
        expect(part.lyrics).toBe("a way home the end");
        expect(part.starts).toEqual([0, 0.5, 1, 1.5, 2.5]);
    });

    it("goes back to the tempo it had", () => {
        const [part] = readMeasures([note("C", "la")], [FORWARD, note("G", "lo")], [tempo(60), note("C", "me"), BACKWARD]);
        // 120 bpm, 120, then 60; and again from the second measure at 120.
        expect(part.starts).toEqual([0, 0.5, 1, 2, 2.5]);
    });

    it("notes which written measure each sung one is, where they differ", () => {
        const { noteEvents } = musicXMLToEvents(
            parseXmlText(scoreText([note("C", "la")], [FORWARD, note("G", "lo"), BACKWARD], [note("C", "me")]))
        );
        expect(noteEvents.map((e) => [e.measureIdx, e.writtenMeasureIdx ?? null])).toEqual([
            [0, null],
            [1, null],
            [2, 1],
            [3, 2],
        ]);
    });
});
