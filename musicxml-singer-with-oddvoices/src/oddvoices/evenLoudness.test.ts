import { describe, expect, it } from "vitest";

import { evenLoudness } from "./evenLoudness";

const FRAME = 4;

/** A small .voice file: its segments' frames, each given as the one value of all its samples. */
const voiceOf = (segments: Record<string, { isVowel?: boolean; frames: number[] }>) => {
    const bytes: number[] = [];
    const string = (text: string) => bytes.push(...[...text].map((char) => char.charCodeAt(0)), 0);
    const int32 = (value: number) => bytes.push(...new Uint8Array(new Int32Array([value]).buffer));
    string("ODDVOICES\0\0");
    int32(48000);
    int32(FRAME);
    ["E", "l", ""].forEach(string);
    for (const [name, { isVowel, frames }] of Object.entries(segments)) {
        string(name);
        int32(frames.length);
        int32(isVowel ? 1 : 0);
    }
    string("");
    const start = bytes.length;
    const samples = Object.values(segments).flatMap(({ frames }) => frames.flatMap((v) => Array(FRAME).fill(v)));
    bytes.push(...new Uint8Array(new Int16Array(samples).buffer));
    const voice = new Uint8Array(bytes);
    const frames = () => {
        const view = new DataView(voice.buffer);
        return samples.map((_, i) => view.getInt16(start + i * 2, true)).filter((_, i) => i % FRAME === 0);
    };
    return { voice, frames };
};

describe("evenLoudness", () => {
    it("turns transitions that are far louder than the vowels down to about them", () => {
        const { voice, frames } = voiceOf({
            E: { isVowel: true, frames: [1000, -1000, 1000] },
            El: { frames: [1000, 1400, -7000, 3000] },
        });
        evenLoudness(voice);
        expect(frames()).toEqual([1000, -1000, 1000, 1000, 1400, -1500, 1500]);
    });

    it("leaves vowels, quiet transitions and silence as recorded", () => {
        const segments = {
            E: { isVowel: true, frames: [1000, 1000, 9000] },
            _l: { frames: [0, 40, 900] },
        };
        const { voice, frames } = voiceOf(segments);
        evenLoudness(voice);
        expect(frames()).toEqual([1000, 1000, 9000, 0, 40, 900]);
    });

    it("leaves a file that isn't a voice for the engine to refuse", () => {
        const page = new TextEncoder().encode("<!doctype html><title>Not found</title>");
        const before = page.slice();
        evenLoudness(page);
        evenLoudness(new Uint8Array());
        expect(page).toEqual(before);
    });
});
