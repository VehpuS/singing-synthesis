import { describe, expect, it, vi } from "vitest";

import { readScore } from "./readScore";

import SATB_SHORT from "../../../e2e/fixtures/satb-short.musicxml?raw";
import NOT_MUSICXML from "../../../e2e/fixtures/not-musicxml.xml?raw";

describe("readScore", () => {
    it("splits a MusicXML score into its parts", () => {
        const result = readScore("satb-short.musicxml", SATB_SHORT);
        expect("parts" in result && result.parts.map((part) => part.splitParams.partName)).toEqual([
            "Soprano",
            "Alto",
            "Tenor",
            "Bass",
        ]);
    });

    it("says when a file is not a MusicXML score", () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(readScore("notes.xml", NOT_MUSICXML)).toEqual({
            error: "“notes.xml” is not a MusicXML score this app can read.",
        });
    });
});
