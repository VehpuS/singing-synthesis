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

    it("makes each part's Sinsy input with its oddvoices input (sinsy-wasm-engine 3.2)", () => {
        const result = readScore("satb-short.musicxml", SATB_SHORT);
        if (!("parts" in result)) throw new Error("expected parts");
        for (const part of result.parts) {
            const lines = part.uscore.split("\n");
            expect(lines[0]).toBe("voice en");
            expect(lines.some((line) => line.startsWith("note "))).toBe(true);
            for (const line of lines.slice(1)) expect(line).toMatch(/^(rest \d+|note \d+ [a-z']+ \d+ 0 [01] 0 0 0)$/);
        }
    });

    it("says when a file is not a MusicXML score", () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(readScore("notes.xml", NOT_MUSICXML)).toEqual({
            error: "“notes.xml” is not a MusicXML score this app can read.",
        });
    });
});
