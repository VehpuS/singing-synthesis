import { describe, expect, it } from "vitest";

import { createSplitOddVoiceJsonInputsFromMusicXml } from "..";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";

import TEMPO_EXAMPLE from "../../../../test_music_sheets/tempo-example.xml?raw";
import CHORD_EXAMPLE_2 from "../../../../test_music_sheets/chord-example-2.xml?raw";
import BELIEVE from "./believe.musicxml?raw";
import SATB_SHORT from "../../../e2e/fixtures/satb-short.musicxml?raw";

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
        for (const { hasNoLyrics, hasNonLatinLyrics, output } of createSplitOddVoiceJsonInputsFromMusicXml(
            parseXmlText(BELIEVE)
        )) {
            expect(hasNoLyrics).toBe(false);
            expect(hasNonLatinLyrics).toBe(false);
            expect(output.lyrics).not.toMatch(/^ah( ah)*$/);
        }
    });

    // sinsy-languages L.2: oddvoices reads only a to z, so words in another writing system are sung on "ah".
    it("sings words in another writing system on 'ah', one syllable per note, and flags the part", () => {
        const hebrew = SATB_SHORT.replace(/<text>[^<]*<\/text>/g, "<text>לָה</text>");
        const outputs = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(hebrew));
        expect(outputs.length).toBeGreaterThan(0);
        for (const { output, hasNoLyrics, hasNonLatinLyrics, unparsedPartEvents } of outputs) {
            expect(hasNoLyrics).toBe(false);
            expect(hasNonLatinLyrics).toBe(true);
            // The score's own words are kept for Sinsy.
            expect(unparsedPartEvents.noteEvents.some((e) => e.lyrics?.includes("לָה"))).toBe(true);
            const syllables = unparsedPartEvents.noteEvents.filter((e) => !e.isRest && e.lyrics?.trim()).length;
            expect(syllables).toBeGreaterThan(0);
            expect(output.lyrics.split(" ")).toEqual(Array(syllables).fill("ah"));
        }
    });

    it("keeps a part's English words when only some syllables are in another writing system", () => {
        let first = true;
        const mixed = SATB_SHORT.replace(/<text>[^<]*<\/text>/g, (text) => {
            if (!first) return text;
            first = false;
            return "<text>לָה</text>";
        });
        const [soprano] = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(mixed));
        const [original] = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(SATB_SHORT));
        expect(soprano.hasNonLatinLyrics).toBe(true);
        expect(soprano.output.lyrics.split(" ")[0]).toBe("ah");
        expect(soprano.output.lyrics.split(" ").slice(1)).toEqual(original.output.lyrics.split(" ").slice(1));
    });
});
