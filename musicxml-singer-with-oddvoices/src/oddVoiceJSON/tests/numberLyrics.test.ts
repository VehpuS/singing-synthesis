import { describe, expect, it } from "vitest";

import { note, read } from "./smallScores";

// Lyrics that an XML parser may take for something other than text (e2e-browser-tests F.16).

describe("lyrics that look like numbers or booleans", () => {
    it.each(["true", "false"])("sings the word %j", (word) => {
        const [part] = read(note("C", "la"), note("G", word), note("A", "lo"));
        expect(part.lyrics).toBe(`la ${word} lo`);
        expect(part.uscore[1]).toBe(`note 480 ${word} 67 0 0 0 0 0`);
    });

    it.each(["2", "0", "007", "1.5"])("sings %j on 'ah', and the words after it on their own notes", (number) => {
        const [part] = read(note("C", "la"), note("G", number), note("A", "lo"));
        expect(part.lyrics).toBe("la ah lo");
        expect(part.starts).toEqual([0, 0.5, 1]);
        expect(part.uscore).toEqual([
            "note 480 la 60 0 0 0 0 0",
            "note 480 ah 67 0 0 0 0 0",
            "note 480 lo 69 0 0 0 0 0",
        ]);
    });
});
