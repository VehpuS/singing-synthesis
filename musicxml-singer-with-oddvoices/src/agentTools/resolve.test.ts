import { describe, expect, it } from "vitest";

import type { SplitParams } from "../oddVoiceJSON";
import { partNames, resolveLanguage, resolvePart } from "./resolve";

const part = (partName: string, extra: Partial<SplitParams> = {}) => ({
    splitParams: {
        partIdx: 0,
        partName,
        numVoices: 1,
        voice: 1,
        largestChordLvl: 1,
        chordLevel: 1,
        ...extra,
    } as SplitParams,
});

describe("partNames", () => {
    it("uses the page's labels, numbering only names that repeat", () => {
        const parts = [
            part("Soprano"),
            part("Alto", { numVoices: 2, voice: 1 }),
            part("Alto", { numVoices: 2, voice: 2 }),
            part("Voice"),
            part("Voice"),
        ];
        expect(partNames(parts)).toEqual(["Soprano", "Alto, voice 1", "Alto, voice 2", "Voice (4)", "Voice (5)"]);
    });
});

describe("resolvePart", () => {
    const parts = [part("Soprano"), part("Alto", { numVoices: 2, voice: 1 }), part("Alto", { numVoices: 2, voice: 2 })];

    it("finds a part by its name, its score name when unique, or its number", () => {
        expect(resolvePart(parts, "alto, voice 2")).toBe(2);
        expect(resolvePart(parts, "soprano")).toBe(0);
        expect(resolvePart(parts, "2")).toBe(1);
        expect(resolvePart(parts, "Part 3")).toBe(2);
    });

    it("names the choices when a name fits two parts or none", () => {
        expect(() => resolvePart(parts, "Alto")).toThrow(
            'More than one part is called "Alto": "Alto, voice 1", "Alto, voice 2". Name one of them.'
        );
        expect(() => resolvePart(parts, "Bass")).toThrow(
            'The score has no part "Bass". Its parts are "Soprano", "Alto, voice 1", "Alto, voice 2".'
        );
        expect(() => resolvePart(parts, "4")).toThrow("no part");
    });

    it("says so when no score is loaded", () => {
        expect(() => resolvePart([], "Soprano")).toThrow("No score is loaded");
    });
});

describe("resolveLanguage", () => {
    it("takes a code or a name, in any case and with or without accents", () => {
        expect(resolveLanguage("he")).toBe("he");
        expect(resolveLanguage("Hebrew")).toBe("he");
        expect(resolveLanguage("HEBREW")).toBe("he");
        expect(resolveLanguage("pt-BR")).toBe("pt-BR");
    });

    it("picks the main language for a plain name", () => {
        expect(resolveLanguage("Spanish")).toBe("es");
        expect(resolveLanguage("English")).toBe("en");
        expect(resolveLanguage("French")).toBe("fr");
    });

    it("lists the choices when a name fits several, and refuses what Sinsy doesn't sing", () => {
        expect(() => resolveLanguage("Chinese")).toThrow(/fits more than one language: .*\(cmn\).*Pass its code\./);
        expect(() => resolveLanguage("Martian")).toThrow('Sinsy doesn\'t sing "Martian"');
    });
});
