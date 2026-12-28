import fs from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { CHOIR_SAMPLE, LANGUAGE_DEMOS } from ".";
import { readScore } from "../components/App/readScore";

// The language demos (openspec/changes/language-demo-samples). Each must read as one part in its language, stay in the
// range Sinsy sings well, and match the uscore the Node smoke test sings (scripts/sinsy-smoke.mjs), so that test
// checks what the app sings. After changing a demo, regenerate the uscores with
// `UPDATE_DEMO_USCORES=1 npx vitest run src/samples`.

const samplesDir = resolve(__dirname, "../../public/samples");
const uscoresDir = resolve(__dirname, "../../scripts/sinsy-demos");
const uscoreFile = (file: string) => resolve(uscoresDir, file.replace(/\.musicxml$/, ".uscore"));

const read = (file: string) => {
    const result = readScore(file, fs.readFileSync(resolve(samplesDir, file), "utf8"));
    if ("error" in result) throw new Error(result.error);
    return result;
};

describe("sample scores", () => {
    it("the choir sample is the four-part score, with no voice of its own (keep-voice-every-language)", () => {
        expect(read(CHOIR_SAMPLE.file).parts).toHaveLength(4);
        expect(CHOIR_SAMPLE).not.toHaveProperty("voice");
    });

    it("has a demo for each of the seven languages tested by ear except English, which the choir sample covers", () => {
        expect(LANGUAGE_DEMOS.map((demo) => demo.language).sort()).toEqual(["cmn", "de", "es", "he", "ja", "ru"]);
    });

    it.each(LANGUAGE_DEMOS.map((demo) => [demo.label, demo] as const))("%s: one part in its language", (_, demo) => {
        const { parts, guessedLanguage } = read(demo.file);
        // No voice of its own: the part keeps whichever voice it has (keep-voice-every-language).
        expect(demo).not.toHaveProperty("voice");
        expect(parts).toHaveLength(1);
        // The score tags its lyrics, so the app's guess is the demo's language.
        expect(guessedLanguage).toBe(demo.language);
        expect(parts[0].uscore.split("\n")[0]).toBe(`voice ${demo.language}`);
    });

    it.each(LANGUAGE_DEMOS.map((demo) => [demo.label, demo] as const))(
        "%s: every note has a syllable, between C4 and A4",
        (_, demo) => {
            const { parts } = read(demo.file);
            const notes = parts[0].uscore.split("\n").filter((line) => line.startsWith("note "));
            expect(notes.length).toBe(parts[0].sinsySyllableCount);
            for (const note of notes) {
                const [, , syllable, pitch] = note.split(" ");
                expect(syllable.length, note).toBeGreaterThan(0);
                expect(Number(pitch), note).toBeGreaterThanOrEqual(60);
                expect(Number(pitch), note).toBeLessThanOrEqual(69);
            }
        }
    );

    it.each(LANGUAGE_DEMOS.map((demo) => [demo.label, demo] as const))(
        "%s: the smoke test sings what the app sings",
        (_, demo) => {
            const { uscore } = read(demo.file).parts[0];
            if (process.env.UPDATE_DEMO_USCORES) fs.writeFileSync(uscoreFile(demo.file), uscore);
            expect(fs.readFileSync(uscoreFile(demo.file), "utf8")).toBe(uscore);
        }
    );
});
