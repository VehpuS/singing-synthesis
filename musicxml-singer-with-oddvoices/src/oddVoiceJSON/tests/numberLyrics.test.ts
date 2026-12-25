import { describe, expect, it } from "vitest";

import { note, read } from "./smallScores";

// Lyrics that an XML parser may take for something other than text (e2e-browser-tests F.16).

describe("lyrics that look like numbers or booleans", () => {
    it.each(["true", "false"])("sings the word %j", (word) => {
        const [part] = read(note("C", "la"), note("G", word), note("A", "lo"));
        expect(part.lyrics).toBe(`la ${word} lo`);
        expect(part.uscore[1]).toBe(`note 480 ${word} 67 0 0 0 0 0`);
    });

    it.each([
        ["2", "two"],
        ["0", "oh"],
        ["7.", "sev'n"],
        ["12", "twelve"],
    ])("sings %j as its word, on both engines", (number, word) => {
        const [part] = read(note("C", "la"), note("G", number), note("A", "lo"));
        expect(part.lyrics).toBe(`la ${word} lo`);
        expect(part.starts).toEqual([0, 0.5, 1]);
        // Sinsy's eSpeak reads the number itself, in the lyrics' language.
        expect(part.uscore[1]).toBe(`note 480 ${parseInt(number, 10)} 67 0 0 0 0 0`);
    });

    it.each(["1.5", "?", "123456"])("sings %j on 'ah', and the words after it on their own notes", (text) => {
        const [part] = read(note("C", "la"), note("G", text), note("A", "lo"));
        expect(part.lyrics).toBe("la ah lo");
        expect(part.starts).toEqual([0, 0.5, 1]);
        expect(part.uscore[1]).toBe("note 480 ah 67 0 0 0 0 0");
    });

    it("leaves out a verse's number beside its first word", () => {
        const [part] = read(note("C", "1. Praise"), note("G", "him"));
        expect(part.lyrics).toBe("Praise him");
        expect(part.uscore[0]).toBe("note 480 praise 60 0 0 0 0 0");
    });
});
