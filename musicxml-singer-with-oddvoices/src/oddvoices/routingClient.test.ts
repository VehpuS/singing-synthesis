import { describe, expect, it, vi } from "vitest";

import { createRoutingClient } from "./routingClient";
import { Voice, allVoices, voiceEngine, voiceGroups } from "./oddvoicesUtils";
import type { OddVoicesEngineClient, SinsyEngineClient, SynthesisInput } from "./synthesisClient";
import { EventType } from "../oddVoiceJSON/oddVoiceHelpers";

const INPUT: SynthesisInput = {
    oddVoiceJson: { lyrics: "la", events: [] },
    lyricNotes: [{ words: 1, continuesWord: false }],
    uscore: "voice en\nnote 960 la 69 0 0 0 0 0",
};
const ODDVOICES_WAV = new Uint8Array([1]);
const SINSY_WAV = new Uint8Array([2]);

const oddvoicesEngine = (): OddVoicesEngineClient => ({
    init: vi.fn(() => Promise.resolve()),
    loadVoice: vi.fn(() => Promise.resolve()),
    sing: vi.fn(() => Promise.resolve(ODDVOICES_WAV)),
    terminate: vi.fn(),
});

/** A Sinsy engine whose `init()` fails while `failing` is true. */
const sinsyEngines = () => {
    const made: SinsyEngineClient[] = [];
    const state = { failing: false };
    const create = vi.fn((): SinsyEngineClient => {
        const engine: SinsyEngineClient = {
            init: vi.fn(() => (state.failing ? Promise.reject(new Error("Failed to fetch sinsy_wasm.wasm")) : Promise.resolve())),
            sing: vi.fn(() => Promise.resolve(SINSY_WAV)),
            phonemes: vi.fn((_: string, syllables: readonly string[]) =>
                state.failing ? Promise.reject(new Error("Failed to fetch he_dict.gz")) : Promise.resolve(syllables.map(() => "l|ˈa"))
            ),
            terminate: vi.fn(),
        };
        made.push(engine);
        return engine;
    });
    return { create, made, state };
};

describe("voiceEngine", () => {
    it("sends the Sinsy voice to Sinsy and every other voice to oddvoices", () => {
        expect(voiceEngine(Voice.sinsy)).toBe("sinsy");
        expect([Voice.air, Voice.cicada, Voice.quake].map(voiceEngine)).toEqual(["oddvoices", "oddvoices", "oddvoices"]);
    });

    it("groups every voice in the Voice menu by its engine, oddvoices first", () => {
        expect(voiceGroups.map(({ engine, label, voices }) => [engine, label, voices])).toEqual([
            ["oddvoices", "oddvoices", [Voice.air, Voice.cicada, Voice.quake]],
            ["sinsy", "Sinsy", [Voice.sinsy]],
        ]);
        expect(voiceGroups.flatMap(({ voices }) => voices).sort()).toEqual([...allVoices].sort());
        for (const { engine, voices } of voiceGroups) {
            for (const voice of voices) expect(voiceEngine(voice)).toBe(engine);
        }
    });
});

describe("createRoutingClient", () => {
    it("sings oddvoices voices with oddvoices and never starts Sinsy for them", async () => {
        const oddvoices = oddvoicesEngine();
        const sinsy = sinsyEngines();
        const client = createRoutingClient({ oddvoices, sinsy: sinsy.create });

        await client.init();
        await client.loadVoice(Voice.cicada);
        expect(await client.sing(INPUT, Voice.cicada)).toBe(ODDVOICES_WAV);

        expect(oddvoices.loadVoice).toHaveBeenCalledWith(Voice.cicada);
        expect(oddvoices.sing).toHaveBeenCalledWith(INPUT.oddVoiceJson, Voice.cicada, INPUT.lyricNotes);
        expect(sinsy.create).not.toHaveBeenCalled();
    });

    it("starts Sinsy on first use of its voice, once, and sings the part's uscore with it", async () => {
        const oddvoices = oddvoicesEngine();
        const sinsy = sinsyEngines();
        const client = createRoutingClient({ oddvoices, sinsy: sinsy.create });

        await client.loadVoice(Voice.sinsy);
        await client.loadVoice(Voice.sinsy);
        expect(await client.sing(INPUT, Voice.sinsy)).toBe(SINSY_WAV);
        expect(await client.sing(INPUT, Voice.sinsy)).toBe(SINSY_WAV);

        expect(sinsy.create).toHaveBeenCalledTimes(1);
        expect(sinsy.made[0].init).toHaveBeenCalledTimes(1);
        expect(sinsy.made[0].sing).toHaveBeenCalledWith(INPUT.uscore);
        expect(oddvoices.loadVoice).not.toHaveBeenCalled();
        expect(oddvoices.sing).not.toHaveBeenCalled();
    });

    it("reports a failed Sinsy start, and starts a new Sinsy engine on the next load (Retry)", async () => {
        const sinsy = sinsyEngines();
        const client = createRoutingClient({ oddvoices: oddvoicesEngine(), sinsy: sinsy.create });

        sinsy.state.failing = true;
        await expect(client.loadVoice(Voice.sinsy)).rejects.toThrow("Failed to fetch sinsy_wasm.wasm");

        sinsy.state.failing = false;
        await client.loadVoice(Voice.sinsy);
        expect(await client.sing(INPUT, Voice.sinsy)).toBe(SINSY_WAV);

        expect(sinsy.made).toHaveLength(2);
        expect(sinsy.made[0].terminate).toHaveBeenCalled();
        expect(sinsy.made[1].sing).toHaveBeenCalledWith(INPUT.uscore);
    });

    it("stops both engines on terminate, and makes no Sinsy engine afterwards", async () => {
        const oddvoices = oddvoicesEngine();
        const sinsy = sinsyEngines();
        const client = createRoutingClient({ oddvoices, sinsy: sinsy.create });
        await client.loadVoice(Voice.sinsy);

        client.terminate();

        expect(oddvoices.terminate).toHaveBeenCalled();
        expect(sinsy.made[0].terminate).toHaveBeenCalled();
        await expect(client.sing(INPUT, Voice.sinsy)).rejects.toThrow("Sinsy worker terminated");
        expect(sinsy.create).toHaveBeenCalledTimes(1);
    });

    it("stops only oddvoices when Sinsy was never used", () => {
        const oddvoices = oddvoicesEngine();
        const sinsy = sinsyEngines();
        createRoutingClient({ oddvoices, sinsy: sinsy.create }).terminate();
        expect(oddvoices.terminate).toHaveBeenCalled();
        expect(sinsy.create).not.toHaveBeenCalled();
    });

    // openspec/changes/oddvoices-other-scripts task 4.1.
    const NOTE_ON = { type: EventType.NoteOn, time: 0, frequency: 440, formantShift: 1, phonemeSpeed: 1 };
    const HEBREW: SynthesisInput = {
        oddVoiceJson: { lyrics: "ah ah", events: [NOTE_ON, { ...NOTE_ON, time: 1 }] },
        uscore: "voice he\nnote 960 לָה 69 0 0 0 0 0\nnote 960 לוֹ 69 0 0 0 0 0",
    };

    it("sings an oddvoices part's Hebrew words as Sinsy's engine pronounces them, fetching each once", async () => {
        const oddvoices = oddvoicesEngine();
        const sinsy = sinsyEngines();
        const client = createRoutingClient({ oddvoices, sinsy: sinsy.create });
        expect(await client.sing(HEBREW, Voice.air)).toBe(ODDVOICES_WAV);
        await client.sing(HEBREW, Voice.cicada);

        expect(sinsy.made).toHaveLength(1);
        expect(sinsy.made[0].phonemes).toHaveBeenCalledTimes(1);
        expect(sinsy.made[0].phonemes).toHaveBeenCalledWith("he", ["לָה", "לוֹ"]);
        expect(sinsy.made[0].sing).not.toHaveBeenCalled();
        expect(oddvoices.sing).toHaveBeenCalledWith({ ...HEBREW.oddVoiceJson, lyrics: "/lA/ /lA/" }, Voice.air, undefined);
    });

    it("sings the words as before, and says so, when their pronunciation can't be fetched", async () => {
        const oddvoices = oddvoicesEngine();
        const sinsy = sinsyEngines();
        sinsy.state.failing = true;
        const onPronunciationFailed = vi.fn();
        const client = createRoutingClient({ oddvoices, sinsy: sinsy.create, onPronunciationFailed });
        expect(await client.sing(HEBREW, Voice.air)).toBe(ODDVOICES_WAV);
        expect(oddvoices.sing).toHaveBeenCalledWith(HEBREW.oddVoiceJson, Voice.air, undefined);
        expect(onPronunciationFailed).toHaveBeenCalledWith(HEBREW, expect.any(Error));
        expect(client.pronunciationFailed(HEBREW)).toBe(true);
        expect(client.pronunciationFailed(INPUT)).toBe(false);

        // Retry asks again.
        sinsy.state.failing = false;
        await client.sing(HEBREW, Voice.air);
        expect(oddvoices.sing).toHaveBeenLastCalledWith({ ...HEBREW.oddVoiceJson, lyrics: "/lA/ /lA/" }, Voice.air, undefined);
        expect(client.pronunciationFailed(HEBREW)).toBe(false);
    });
});
