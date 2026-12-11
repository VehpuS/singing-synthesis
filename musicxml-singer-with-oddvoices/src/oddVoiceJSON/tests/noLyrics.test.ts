import { describe, expect, it } from "vitest";

import { createSplitOddVoiceJsonInputsFromMusicXml } from "..";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";

import TEMPO_EXAMPLE from "../../../../test_music_sheets/tempo-example.xml?raw";
import CHORD_EXAMPLE_2 from "../../../../test_music_sheets/chord-example-2.xml?raw";
import BELIEVE from "./believe.musicxml?raw";

// Scores without words are sung on "ah", one syllable per note (e2e-browser-tests F.5).

const notesOf = (events: { type: string }[]) => events.filter((e) => e.type === "noteOn").length;

describe("parts without lyrics", () => {
    it.each([
        ["tempo-example.xml", TEMPO_EXAMPLE],
        ["chord-example-2.xml", CHORD_EXAMPLE_2],
    ])("%s: every part sings 'ah' on each note and is flagged", (_, xml) => {
        const outputs = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(xml));
        expect(outputs.length).toBeGreaterThan(0);
        for (const { output, hasNoLyrics, unparsedPartEvents } of outputs) {
            expect(hasNoLyrics).toBe(true);
            const notes = unparsedPartEvents.noteEvents.filter((e) => !e.isRest).length;
            expect(notes).toBeGreaterThan(0);
            expect(output.lyrics.split(" ")).toEqual(Array(notes).fill("ah"));
            expect(notesOf(output.events)).toBe(notes);
        }
    });

    it("leaves parts with lyrics as they are", () => {
        for (const { hasNoLyrics, output } of createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(BELIEVE))) {
            expect(hasNoLyrics).toBe(false);
            expect(output.lyrics).not.toMatch(/^ah( ah)*$/);
        }
    });
});
