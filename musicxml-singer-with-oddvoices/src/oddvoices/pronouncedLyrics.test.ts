import { describe, expect, it, vi } from "vitest";

import { readScore, withEditedLyrics, withLyricsLanguages } from "../components/App/readScore";
import { EventType } from "../oddVoiceJSON/oddVoiceHelpers";
import { needsPronunciation, withPronouncedLyrics } from "./pronouncedLyrics";
// eSpeak's answers for the language demos' syllables, among others (ipaToXsampa.test.ts).
import samples from "./espeakSyllableSamples.json";

import SATB_SHORT from "../../e2e/fixtures/satb-short.musicxml?raw";
import LANGUAGE_HE from "../../public/samples/language-he.musicxml?raw";
import LANGUAGE_RU from "../../public/samples/language-ru.musicxml?raw";
import LANGUAGE_JA from "../../public/samples/language-ja.musicxml?raw";
import LANGUAGE_CMN from "../../public/samples/language-cmn.musicxml?raw";
import LANGUAGE_DE from "../../public/samples/language-de.musicxml?raw";
import LANGUAGE_ES from "../../public/samples/language-es.musicxml?raw";

// openspec/changes/oddvoices-other-scripts task 4.1.

const espeak = vi.fn(async (voice: string, syllables: readonly string[]) =>
    syllables.map((syllable) => (samples as Record<string, Record<string, string>>)[voice]?.[syllable] ?? "")
);

const partsOf = (name: string, text: string) => {
    const result = readScore(name, text);
    if (!("parts" in result)) throw new Error(result.error);
    return result.parts;
};

const notesStarted = (part: { output: { events: { type: EventType }[] } }) =>
    part.output.events.filter((event) => event.type === EventType.NoteOn).length;

describe("withPronouncedLyrics", () => {
    it.each([
        ["Hebrew", LANGUAGE_HE],
        ["Russian", LANGUAGE_RU],
        ["Japanese", LANGUAGE_JA],
        ["Mandarin", LANGUAGE_CMN],
        ["German", LANGUAGE_DE],
        ["Spanish", LANGUAGE_ES],
    ])("sings the %s demo's words as eSpeak pronounces them, one word per note", async (_, text) => {
        for (const part of partsOf("demo.musicxml", text)) {
            const json = await withPronouncedLyrics({ oddVoiceJson: part.output, uscore: part.uscore }, espeak);
            const words = json.lyrics.split(" ");
            expect(words).toHaveLength(notesStarted(part));
            for (const word of words) expect(word).toMatch(/^\/[^/ ]+\/$/);
            expect(json.events).toBe(part.output.events);
        }
    });

    it("pronounces the Hebrew demo's first syllable from eSpeak's answer", async () => {
        const [part] = partsOf("language-he.musicxml", LANGUAGE_HE);
        const json = await withPronouncedLyrics({ oddVoiceJson: part.output, uscore: part.uscore }, espeak);
        // "בּוֹ" is "b|ˈo" from eSpeak.
        expect(json.lyrics.split(" ")[0]).toBe("/boU/");
    });

    it("leaves an English score as it is, without asking for any pronunciation", async () => {
        const phonemes = vi.fn(espeak);
        for (const part of partsOf("satb-short.musicxml", SATB_SHORT)) {
            expect(needsPronunciation(part.uscore)).toBe(false);
            const input = { oddVoiceJson: part.output, uscore: part.uscore };
            expect(await withPronouncedLyrics(input, phonemes)).toBe(part.output);
        }
        expect(phonemes).not.toHaveBeenCalled();
    });

    it("pronounces Latin letters too when the language isn't English (design Decision 3)", async () => {
        const [soprano] = partsOf("satb-short.musicxml", SATB_SHORT);
        const spanish = withLyricsLanguages(soprano, {
            song: { language: "es", guessed: false },
            changes: [],
        });
        expect(needsPronunciation(spanish.uscore)).toBe(true);
        const phonemes = vi.fn(async (_: string, syllables: readonly string[]) => syllables.map(() => "l|ˈa"));
        const json = await withPronouncedLyrics({ oddVoiceJson: spanish.output, uscore: spanish.uscore }, phonemes);
        expect(phonemes.mock.calls.every(([voice]) => voice === "es")).toBe(true);
        expect(json.lyrics.split(" ")).toEqual(Array(notesStarted(spanish)).fill("/lA/"));
    });

    it("sings English words in a Hebrew part as written", async () => {
        const [part] = partsOf("language-he.musicxml", LANGUAGE_HE);
        const [, ...hebrew] = part.sinsyScoreLyrics!.split(" ");
        const mixed = withEditedLyrics(part, ["sing", ...hebrew].join(" "));
        const json = await withPronouncedLyrics({ oddVoiceJson: mixed.output, uscore: mixed.uscore }, espeak);
        const words = json.lyrics.split(" ");
        expect(words).toHaveLength(notesStarted(mixed));
        expect(words[0]).toBe("sing");
        expect(words[1]).toMatch(/^\/[^/]+\/$/);
    });

    it("sings a syllable eSpeak can't pronounce on one note as it does today", async () => {
        const input = {
            oddVoiceJson: { lyrics: "", events: [{ type: EventType.NoteOn, time: 0, frequency: 0, formantShift: 1, phonemeSpeed: 1 }] },
            uscore: "voice ja\nnote 960 ん 60 0 0 0 0 0",
        };
        expect((await withPronouncedLyrics(input, espeak)).lyrics).toBe("ah");
        const spanish = { ...input, uscore: "voice es\nnote 960 rrí 60 0 0 0 0 0" };
        expect((await withPronouncedLyrics(spanish, espeak)).lyrics).toBe("rr");
    });

    it("asks once per language for the syllables it hasn't fetched yet, and remembers them", async () => {
        const [part] = partsOf("language-he.musicxml", LANGUAGE_HE);
        const input = { oddVoiceJson: part.output, uscore: part.uscore };
        const phonemes = vi.fn(espeak);
        const cache = new Map<string, Promise<string>>();
        const first = await withPronouncedLyrics(input, phonemes, cache);
        expect(phonemes).toHaveBeenCalledTimes(1);
        const syllables = phonemes.mock.calls[0][1];
        expect(new Set(syllables).size).toBe(syllables.length);
        expect(await withPronouncedLyrics(input, phonemes, cache)).toEqual(first);
        expect(phonemes).toHaveBeenCalledTimes(1);
    });

    it("sings the words as written when the syllables don't line up with the notes", async () => {
        const input = {
            oddVoiceJson: { lyrics: "la la", events: [] },
            uscore: "voice he\nnote 960 לָה 60 0 0 0 0 0",
        };
        expect(await withPronouncedLyrics(input, espeak)).toBe(input.oddVoiceJson);
    });

    it("rejects when the pronunciations can't be fetched", async () => {
        const [part] = partsOf("language-he.musicxml", LANGUAGE_HE);
        const failing = async () => {
            throw new Error("Failed to fetch he_dict.gz");
        };
        await expect(withPronouncedLyrics({ oddVoiceJson: part.output, uscore: part.uscore }, failing)).rejects.toThrow(
            "Failed to fetch"
        );
    });

    it("shares one request between parts sung at once, and asks again after a failure", async () => {
        const [part] = partsOf("language-he.musicxml", LANGUAGE_HE);
        const melody = { oddVoiceJson: part.output, uscore: part.uscore };
        // The same words in two parts sung at once.
        const [soprano, alto] = [melody, { ...melody }];
        const cache = new Map<string, Promise<string>>();
        const failing = vi.fn(async () => {
            throw new Error("Failed to fetch he_dict.gz");
        });
        await expect(withPronouncedLyrics(soprano, failing, cache)).rejects.toThrow("Failed to fetch");
        await Promise.resolve();
        const phonemes = vi.fn(espeak);
        await Promise.all([withPronouncedLyrics(soprano, phonemes, cache), withPronouncedLyrics(alto, phonemes, cache)]);
        expect(phonemes).toHaveBeenCalledTimes(1);
    });
});
