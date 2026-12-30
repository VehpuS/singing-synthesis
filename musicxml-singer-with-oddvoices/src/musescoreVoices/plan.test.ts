import { describe, expect, it } from "vitest";

import { EventType, type OddVoiceJSON } from "../oddVoiceJSON/oddVoiceHelpers";
import { noteEventsOf, type PlayedNote, planPhrase, type Phrase } from "./plan";

/** The engine's readings for the words here, as its dictionary has them. */
const READINGS: Record<string, string> = {
    station: "s t eI S @ n",
    sta: "s t A",
    tion: "t I oU n",
    la: "l A",
    love: "l V v",
};
const engines = {
    pronounce: (word: string) => (READINGS[word] ?? "l A").split(" "),
    isWord: (word: string) => word in READINGS,
    phonemes: async (language: string, syllables: readonly string[]) => syllables.map(() => (language === "he" ? "ʃ|ˈa" : "")),
};

const line = (notes: Array<Partial<PlayedNote>>): PlayedNote[] =>
    notes.map((note, i) => ({
        time: i * 0.5,
        seconds: 0.5,
        pitch: 60 + i,
        ...(note.syllable ? { language: "en" } : {}),
        ...note,
    }));

const oddvoices = async (phrase: Omit<Phrase, "voice">): Promise<OddVoiceJSON> => {
    const plan = await planPhrase({ voice: "air", ...phrase }, engines);
    if (plan.engine !== "oddvoices") throw new Error("planned for Sinsy");
    return JSON.parse(plan.json) as OddVoiceJSON;
};
const starts = ({ events }: OddVoiceJSON) => events.filter(({ type }) => type === EventType.NoteOn).map(({ time }) => time);

describe("noteEventsOf", () => {
    it("puts a rest in each gap and joins notes that MuseScore's rounding left a sliver between", () => {
        const events = noteEventsOf([
            { time: 0, seconds: 0.499999, pitch: 69, syllable: "la" },
            { time: 0.5, seconds: 0.5, pitch: 81, syllable: "la" },
            { time: 1.5, seconds: 0.5, pitch: 69, syllable: "la" },
        ]);
        expect(events.map(({ time, eventSeconds, isRest }) => [time, eventSeconds, isRest])).toEqual([
            [0, 0.5, false],
            [0.5, 0.5, false],
            [1, 0.5, true],
            [1.5, 0.5, false],
        ]);
        expect(events.map(({ frequency }) => frequency)).toEqual([440, 880, undefined, 440]);
    });

    it("holds the syllable before on a note with none, or with only a line under it", () => {
        const events = noteEventsOf(line([{ syllable: "la" }, {}, { syllable: "_" }, { syllable: "la" }]));
        expect(events.map(({ lyricsChanged }) => lyricsChanged)).toEqual([true, false, false, true]);
    });
});

describe("planPhrase", () => {
    it("sings a split word as one, a syllable a note", async () => {
        const json = await oddvoices({
            notes: line([{ syllable: "sta" }, { syllable: "tion", continuesWord: true }])
        });
        expect(json.lyrics).toBe("/steI.S@n/");
        expect(starts(json)).toEqual([0, 0.5]);
    });

    it("starts one syllable for a word held over two notes", async () => {
        const json = await oddvoices({ notes: line([{ syllable: "love" }, {}]) });
        expect(starts(json)).toEqual([0]);
        expect(json.events.filter(({ type }) => type === EventType.SetTargetFrequency)).toHaveLength(2);
    });

    it("sings a phrase with no words on ah", async () => {
        const json = await oddvoices({ notes: line([{}, {}]) });
        expect(json.lyrics).toBe("ah ah");
    });

    it("gives an oddvoices voice the pronunciation of words in another language", async () => {
        const json = await oddvoices({ notes: line([{ syllable: "שָׁ", language: "he" }]) });
        expect(json.lyrics).toBe("/SA/");
    });

    it("sings each syllable in the language it has", async () => {
        const notes = line([{ syllable: "לָ", language: "he" }, { syllable: "_" }, { syllable: "can", language: "es" }]);
        expect(await planPhrase({ voice: "sinsy", notes }, engines)).toEqual({
            engine: "sinsy",
            uscore: [
                "voice he",
                "note 480 לָ 60 0 0 0 1 0",
                "note 480 לָ 61 0 0 0 3 0",
                "voice es",
                "note 480 can 62 0 0 0 0 0",
            ].join("\n"),
        });
    });
});
