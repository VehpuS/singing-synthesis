import { describe, expect, it } from "vitest";

import { createToneWav } from "../oddvoices/fakeOddvoicesClient";
import { WavError, pcmToFloat32, readWav, wavDuration } from "./wav";

interface Chunk {
    id: string;
    body: Uint8Array;
}

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

const fmtChunk = ({ channels = 1, sampleRate = 8000, bits = 16, format = 1 } = {}): Chunk => {
    const body = new Uint8Array(16);
    const view = new DataView(body.buffer);
    view.setUint16(0, format, true);
    view.setUint16(2, channels, true);
    view.setUint32(4, sampleRate, true);
    view.setUint32(8, sampleRate * channels * (bits / 8), true);
    view.setUint16(12, channels * (bits / 8), true);
    view.setUint16(14, bits, true);
    return { id: "fmt ", body };
};

const dataChunk = (samples: number[]): Chunk => {
    const body = new Uint8Array(samples.length * 2);
    const view = new DataView(body.buffer);
    samples.forEach((sample, i) => view.setInt16(i * 2, sample, true));
    return { id: "data", body };
};

/** Builds a RIFF/WAVE file from chunks in the given order, padding odd-sized chunks like the format requires. */
const riff = (chunks: Chunk[], { declaredDataSize }: { declaredDataSize?: number } = {}): Uint8Array => {
    const parts: Uint8Array[] = [];
    for (const { id, body } of chunks) {
        const header = new Uint8Array(8);
        header.set(ascii(id));
        const size = id === "data" && declaredDataSize !== undefined ? declaredDataSize : body.byteLength;
        new DataView(header.buffer).setUint32(4, size, true);
        parts.push(header, body);
        if (body.byteLength % 2) parts.push(new Uint8Array(1));
    }
    const length = 12 + parts.reduce((sum, part) => sum + part.byteLength, 0);
    const bytes = new Uint8Array(length);
    bytes.set(ascii("RIFF"));
    new DataView(bytes.buffer).setUint32(4, length - 8, true);
    bytes.set(ascii("WAVE"), 8);
    let offset = 12;
    for (const part of parts) {
        bytes.set(part, offset);
        offset += part.byteLength;
    }
    return bytes;
};

describe("readWav", () => {
    it("reads the rate, channels and length of the WAVs synthesis produces", () => {
        const wav = readWav(createToneWav(440, 0.5, 22050));

        expect(wav.sampleRate).toBe(22050);
        expect(wav.channels).toBe(1);
        expect(wav.frames).toBe(11025);
        expect(wavDuration(wav)).toBeCloseTo(0.5);
    });

    it("gives a view on the input bytes instead of a copy", () => {
        const bytes = riff([fmtChunk(), dataChunk([1, 2, 3])]);

        const wav = readWav(bytes);

        expect(wav.samples.buffer).toBe(bytes.buffer);
        expect(Array.from(wav.samples)).toEqual([1, 2, 3]);
    });

    it("finds the chunks in any order, past extra and odd-sized chunks", () => {
        const odd = { id: "LIST", body: ascii("abc") };
        const bytes = riff([odd, dataChunk([10, -10]), { id: "junk", body: new Uint8Array(4) }, fmtChunk()]);

        const wav = readWav(bytes);

        expect(wav.frames).toBe(2);
        expect(Array.from(wav.samples)).toEqual([10, -10]);
    });

    it("copies the samples when they sit at an odd offset in memory", () => {
        const file = riff([fmtChunk(), dataChunk([7, -7])]);
        const shifted = new Uint8Array(file.byteLength + 1);
        shifted.set(file, 1);

        const wav = readWav(shifted.subarray(1));

        expect(Array.from(wav.samples)).toEqual([7, -7]);
    });

    it("counts frames across channels", () => {
        const wav = readWav(riff([fmtChunk({ channels: 2 }), dataChunk([1, 2, 3, 4, 5, 6])]));

        expect(wav.channels).toBe(2);
        expect(wav.frames).toBe(3);
    });

    it("rejects a truncated file with a clear error", () => {
        const bytes = riff([fmtChunk(), dataChunk([1, 2, 3, 4])], { declaredDataSize: 100 });

        expect(() => readWav(bytes)).toThrow(WavError);
        expect(() => readWav(bytes)).toThrow(/truncated.*"data" chunk needs 100 bytes but only 8 are present/);
    });

    it("rejects files that are not 16-bit PCM WAV", () => {
        expect(() => readWav(ascii("not a wav file"))).toThrow(/no RIFF\/WAVE header/);
        expect(() => readWav(riff([fmtChunk({ bits: 24 }), dataChunk([0])]))).toThrow(/only 16-bit PCM/);
        expect(() => readWav(riff([fmtChunk({ format: 3, bits: 32 }), dataChunk([0])]))).toThrow(/only 16-bit PCM/);
        expect(() => readWav(riff([dataChunk([0])]))).toThrow(/no "fmt " chunk/);
        expect(() => readWav(riff([fmtChunk()]))).toThrow(/no "data" chunk/);
    });
});

describe("pcmToFloat32", () => {
    it("converts a range of frames to one Float32Array per channel", () => {
        const wav = readWav(riff([fmtChunk({ channels: 2 }), dataChunk([0, 0x4000, -0x8000, 0x7fff, 100, 200])]));

        const [left, right] = pcmToFloat32(wav, 1, 2);

        expect(Array.from(left)).toEqual([-1, 100 / 0x8000]);
        expect(Array.from(right)).toEqual([0x7fff / 0x8000, 200 / 0x8000]);
    });

    it("leaves frames past the end of the file silent", () => {
        const wav = readWav(riff([fmtChunk(), dataChunk([0x4000, 0x4000])]));

        const [mono] = pcmToFloat32(wav, 1, 4);

        expect(Array.from(mono)).toEqual([0.5, 0, 0, 0]);
    });
});
