import { describe, expect, it } from "vitest";

import { EventType, createdOddVoiceJSONEvent } from "../oddVoiceJSON/oddVoiceHelpers";
import { Voice } from "./oddvoicesUtils";
import {
    FAKE_SAMPLE_RATE,
    HOLD_SYNTHESIS,
    OddVoicesClient,
    createToneWav,
    fakeToneForPart,
} from "./fakeOddvoicesClient";

const readAscii = (bytes: Uint8Array, offset: number, length: number) =>
    String.fromCharCode(...bytes.slice(offset, offset + length));

const zeroCrossingsPerSecond = (bytes: Uint8Array) => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const frames = (bytes.byteLength - 44) / 2;
    let crossings = 0;
    let previous = view.getInt16(44, true);
    for (let i = 1; i < frames; i++) {
        const sample = view.getInt16(44 + i * 2, true);
        if ((previous < 0 && sample >= 0) || (previous >= 0 && sample < 0)) crossings++;
        previous = sample;
    }
    return crossings / (frames / FAKE_SAMPLE_RATE);
};

const part = (frequency: number, endTime: number) => ({
    lyrics: "la",
    events: [
        createdOddVoiceJSONEvent({ eventType: EventType.NoteOff, time: 0 }),
        createdOddVoiceJSONEvent({ eventType: EventType.SetTargetFrequency, time: 0, frequency }),
        createdOddVoiceJSONEvent({ eventType: EventType.NoteOn, time: 0 }),
        createdOddVoiceJSONEvent({ eventType: EventType.NoteOff, time: endTime }),
    ],
});

describe("fake oddvoices client", () => {
    it("writes a valid mono 16-bit PCM WAV of the requested length", () => {
        const wav = createToneWav(440, 2);
        const view = new DataView(wav.buffer);
        expect(readAscii(wav, 0, 4)).toBe("RIFF");
        expect(readAscii(wav, 8, 4)).toBe("WAVE");
        expect(readAscii(wav, 36, 4)).toBe("data");
        expect(view.getUint16(20, true)).toBe(1);
        expect(view.getUint16(22, true)).toBe(1);
        expect(view.getUint32(24, true)).toBe(FAKE_SAMPLE_RATE);
        expect(view.getUint16(34, true)).toBe(16);
        expect(view.getUint32(40, true)).toBe(2 * FAKE_SAMPLE_RATE * 2);
        expect(view.getUint32(4, true)).toBe(wav.byteLength - 8);
    });

    it("sings each part at its first target frequency until its last event", () => {
        expect(fakeToneForPart(part(261.63, 4))).toEqual({ frequency: 261.63, seconds: 4 });
        // A sine crosses zero twice per cycle.
        expect(zeroCrossingsPerSecond(createToneWav(440, 1)) / 2).toBeCloseTo(440, -1);
    });

    it("gives parts with different notes different audio", async () => {
        const client = new OddVoicesClient();
        await client.init();
        await client.loadVoice(Voice.air);
        const soprano = await client.sing(part(523.25, 2), Voice.air);
        const bass = await client.sing(part(130.81, 2), Voice.air);
        expect(soprano.byteLength).toBe(bass.byteLength);
        expect(soprano).not.toEqual(bass);
    });

    it("rejects requests after it is terminated", async () => {
        const client = new OddVoicesClient();
        const pending = client.sing(part(440, 1), Voice.air);
        client.terminate();
        await expect(pending).rejects.toThrow("terminated");
    });

    it("holds every answer while a test sets the hold promise", async () => {
        let release: () => void = () => {};
        const hold = globalThis as { [HOLD_SYNTHESIS]?: Promise<void> };
        hold[HOLD_SYNTHESIS] = new Promise<void>((resolve) => (release = resolve));
        try {
            const client = new OddVoicesClient();
            let done = false;
            const pending = client.sing(part(440, 1), Voice.air).then(() => (done = true));
            await new Promise((resolve) => setTimeout(resolve, 20));
            expect(done).toBe(false);
            release();
            await pending;
            expect(done).toBe(true);
        } finally {
            delete hold[HOLD_SYNTHESIS];
        }
    });
});
