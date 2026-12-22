import { describe, expect, it } from "vitest";

import { FAKE_SAMPLE_RATE, createToneWav } from "../oddvoices/fakeOddvoicesClient";
import { FAKE_PHONEMES, SinsyClient, fakeToneForUscore, SINSY_CALLS } from "./fakeSinsyClient";

const SOPRANO = "voice en\nrest 480\nnote 960 la 72 0 0 0 0 0\nnote 1440 lo 74 0 0 0 0 0";

describe("fake Sinsy client", () => {
    it("fakes a part as its first note's pitch, lasting the whole uscore", () => {
        const { frequency, seconds } = fakeToneForUscore(SOPRANO);
        expect(frequency).toBeCloseTo(523.25, 1);
        expect(seconds).toBe(3);
    });

    it("uses A4 for a part with only rests", () => {
        expect(fakeToneForUscore("voice en\nrest 960")).toEqual({ frequency: 440, seconds: 1 });
    });

    it("sings a WAV of the part's length", async () => {
        const client = new SinsyClient();
        await client.init();
        const wav = await client.sing(SOPRANO);
        expect((wav.byteLength - 44) / 2 / FAKE_SAMPLE_RATE).toBe(3);
    });

    it("rejects once terminated, like the real worker", async () => {
        const client = new SinsyClient();
        const pending = client.sing(SOPRANO);
        client.terminate();
        await expect(pending).rejects.toThrow("Sinsy worker terminated");
    });

    it("logs each start, init and sing, so tests can tell whether Sinsy was used", async () => {
        const holder = globalThis as { [SINSY_CALLS]?: string[] };
        delete holder[SINSY_CALLS];
        const client = new SinsyClient();
        await client.init();
        await client.sing("voice en\nnote 960 la 69 0 0 0 0 0");
        expect(holder[SINSY_CALLS]).toEqual(["start", "init", "sing"]);
        delete holder[SINSY_CALLS];
    });

    it("sings different bytes from the fake oddvoices tone for the same pitch and length", async () => {
        const client = new SinsyClient();
        await client.init();
        const sinsy = await client.sing("voice en\nnote 960 la 69 0 0 0 0 0");
        const oddvoices = createToneWav(440, 1);
        expect(sinsy.length).toBe(oddvoices.length);
        expect(sinsy).not.toEqual(oddvoices);
    });

    it("answers one fake pronunciation per syllable and logs the request", async () => {
        const holder = globalThis as { [SINSY_CALLS]?: string[] };
        delete holder[SINSY_CALLS];
        const client = new SinsyClient();
        expect(await client.phonemes("en", ["la", "lo"])).toEqual([FAKE_PHONEMES, FAKE_PHONEMES]);
        expect(holder[SINSY_CALLS]).toEqual(["start", "phonemes"]);
        delete holder[SINSY_CALLS];
    });
});
