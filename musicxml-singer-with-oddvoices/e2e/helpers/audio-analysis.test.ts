import { describe, expect, it } from "vitest";

import { createToneWav } from "../../src/oddvoices/fakeOddvoicesClient";
import SATB_SHORT_PINNED from "../fixtures/satb-short.oddvoices.json";
import {
    AUDIO_THRESHOLDS,
    type Wav,
    centsBetween,
    checkPartAudio,
    expectedLength,
    expectedNotes,
    gapsBetween,
    parseWav,
    pitchAt,
    rmsDbfs,
    windowedRms,
    yinPitch,
} from "./audio-analysis";

// Runs under Vitest (not Playwright): the browser scenarios trust these helpers to judge generated audio.

const SAMPLE_RATE = 22050;

/** A WAV of the given samples per channel, 32-bit float in WAVE_FORMAT_EXTENSIBLE, or 24-bit integer PCM. */
function makeWav(channels: Float32Array[], format: "float32-extensible" | "pcm24", sampleRate = SAMPLE_RATE) {
    const bytesPerSample = format === "pcm24" ? 3 : 4;
    const frames = channels[0].length;
    const fmtSize = format === "pcm24" ? 16 : 40;
    const dataSize = frames * channels.length * bytesPerSample;
    const bytes = new Uint8Array(12 + 8 + fmtSize + 8 + dataSize);
    const view = new DataView(bytes.buffer);
    const ascii = (offset: number, text: string) =>
        [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
    ascii(0, "RIFF");
    view.setUint32(4, bytes.length - 8, true);
    ascii(8, "WAVE");
    ascii(12, "fmt ");
    view.setUint32(16, fmtSize, true);
    view.setUint16(20, format === "pcm24" ? 1 : 0xfffe, true);
    view.setUint16(22, channels.length, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * channels.length * bytesPerSample, true);
    view.setUint16(32, channels.length * bytesPerSample, true);
    view.setUint16(34, bytesPerSample * 8, true);
    if (format === "float32-extensible") {
        view.setUint16(36, 22, true); // extension size
        view.setUint16(38, 32, true); // valid bits
        view.setUint32(40, 0, true); // channel mask
        view.setUint16(44, 3, true); // sub-format: IEEE float (rest of the GUID left zero)
    }
    const dataStart = 12 + 8 + fmtSize;
    ascii(dataStart, "data");
    view.setUint32(dataStart + 4, dataSize, true);
    for (let frame = 0; frame < frames; frame++) {
        channels.forEach((channel, c) => {
            const offset = dataStart + 8 + (frame * channels.length + c) * bytesPerSample;
            if (format === "pcm24") {
                const value = Math.round(channel[frame] * 0x7fffff);
                view.setUint8(offset, value & 0xff);
                view.setUint8(offset + 1, (value >> 8) & 0xff);
                view.setInt8(offset + 2, value >> 16);
            } else {
                view.setFloat32(offset, channel[frame], true);
            }
        });
    }
    return bytes;
}

const sine = (frequency: number, seconds: number, amplitude = 0.5) =>
    Float32Array.from(
        { length: Math.round(seconds * SAMPLE_RATE) },
        (_, i) => amplitude * Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE)
    );

describe("parseWav", () => {
    it("reads the 16-bit PCM files the fake synthesizer writes", () => {
        const wav = parseWav(createToneWav(440, 1.5, SAMPLE_RATE));
        expect(wav).toMatchObject({ sampleRate: SAMPLE_RATE, channels: 1, duration: 1.5 });
        expect(Math.max(...wav.samples)).toBeCloseTo(0.3, 3);
    });

    it("reads 32-bit float (extensible) and 24-bit PCM, mixing stereo to mono", () => {
        const left = sine(440, 0.5, 0.5);
        const right = left.map((s) => -s * 0.5);
        for (const format of ["float32-extensible", "pcm24"] as const) {
            const wav = parseWav(makeWav([left, right], format));
            expect(wav.channels).toBe(2);
            expect(wav.duration).toBeCloseTo(0.5, 4);
            expect(wav.samples[100]).toBeCloseTo((left[100] + right[100]) / 2, 5);
        }
    });

    it("rejects a truncated WAV", () => {
        const bytes = createToneWav(440, 1, SAMPLE_RATE);
        expect(() => parseWav(bytes.subarray(0, bytes.length - 100))).toThrow(/Truncated WAV/);
    });

    it("rejects a file that is not a WAV", () => {
        expect(() => parseWav(new TextEncoder().encode("<score-partwise/>"))).toThrow(/Not a WAV/);
    });
});

describe("loudness", () => {
    it("reads silence below −90 dBFS", () => {
        expect(rmsDbfs(new Float32Array(SAMPLE_RATE))).toBeLessThan(-90);
        expect(windowedRms({ samples: new Float32Array(SAMPLE_RATE), sampleRate: SAMPLE_RATE })[0].dbfs).toBeLessThan(
            -90
        );
        // Dither-level noise (±1 LSB of 16-bit) also counts as silence.
        expect(rmsDbfs(Float32Array.from({ length: 1000 }, (_, i) => (i % 2 ? 1 : -1) / 0x8000))).toBeLessThan(-90);
    });

    it("reads a 0.3-amplitude sine at about −13.5 dBFS in every 20 ms window", () => {
        const windows = windowedRms(parseWav(createToneWav(440, 1, SAMPLE_RATE)));
        expect(windows).toHaveLength(50);
        expect(windows[1].time).toBeCloseTo(AUDIO_THRESHOLDS.rmsWindowSeconds, 3);
        for (const { dbfs } of windows) expect(dbfs).toBeCloseTo(20 * Math.log10(0.3 / Math.SQRT2), 0);
    });
});

describe("yinPitch", () => {
    it("reads a 440 Hz tone as 440 ± 1 Hz", () => {
        const wav = parseWav(createToneWav(440, 1, SAMPLE_RATE));
        expect(pitchAt(wav, 0.5)).toBeCloseTo(440, 0);
        expect(Math.abs(pitchAt(wav, 0.5)! - 440)).toBeLessThan(1);
    });

    it.each([130.81, 196, 329.63, 523.25, 880])("reads %f Hz within 5 cents", (frequency) => {
        const pitch = yinPitch(sine(frequency, 0.1), SAMPLE_RATE);
        expect(Math.abs(centsBetween(pitch!, frequency))).toBeLessThan(5);
    });

    it("reads the fundamental of a tone with strong harmonics, not an octave up", () => {
        const fundamental = 220;
        const voiced = sine(fundamental, 0.1, 0.2).map(
            (s, i) =>
                s +
                0.4 * Math.sin((2 * Math.PI * 2 * fundamental * i) / SAMPLE_RATE) +
                0.3 * Math.sin((2 * Math.PI * 3 * fundamental * i) / SAMPLE_RATE)
        );
        expect(Math.abs(centsBetween(yinPitch(voiced, SAMPLE_RATE)!, fundamental))).toBeLessThan(5);
        const lenient = yinPitch(voiced, SAMPLE_RATE, { threshold: AUDIO_THRESHOLDS.yinFallbackThreshold });
        expect(Math.abs(centsBetween(lenient!, fundamental)), "at the full lane's threshold").toBeLessThan(5);
    });

    it("finds no pitch in silence or noise", () => {
        expect(yinPitch(new Float32Array(2048), SAMPLE_RATE)).toBeUndefined();
        let seed = 1;
        const noise = Float32Array.from(
            { length: 2048 },
            () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
        );
        expect(yinPitch(noise, SAMPLE_RATE)).toBeUndefined();
    });
});

describe("expected notes from a part's JSON", () => {
    const [soprano, alto] = SATB_SHORT_PINNED.map((part) => part.output);

    it("reads one note per noteOn, at the frequency set before it", () => {
        const notes = expectedNotes(soprano);
        expect(notes).toHaveLength(16);
        expect(notes[0]).toEqual({ start: 0, end: 1, frequency: expect.closeTo(523.25, 2) });
        expect(notes[15]).toEqual({ start: 15, end: 16, frequency: expect.closeTo(523.25, 2) });
        expect(expectedLength(soprano)).toBe(16);
    });

    it("splits a melisma (pitch changes during one note) into one note per pitch", () => {
        const event = (type: string, time: number, frequency = 0) => ({ type, time, frequency });
        expect(
            expectedNotes({
                events: [
                    event("setTargetFrequency", 0, 440),
                    event("noteOn", 0),
                    event("setTargetFrequency", 1, 494),
                    event("setTargetFrequency", 1.5, 494),
                    event("setTargetFrequency", 2, 523),
                    event("noteOff", 3),
                ],
            })
        ).toEqual([
            { start: 0, end: 1, frequency: 440 },
            { start: 1, end: 2, frequency: 494 },
            { start: 2, end: 3, frequency: 523 },
        ]);
    });

    it("finds the Alto's whole-bar rest as the only gap of at least a second", () => {
        expect(expectedNotes(alto)).toHaveLength(14);
        expect(gapsBetween(expectedNotes(alto))).toEqual([{ start: 6, end: 8 }]);
        expect(gapsBetween(expectedNotes(soprano))).toEqual([]);
    });
});

describe("checkPartAudio", () => {
    const alto = SATB_SHORT_PINNED[1].output;

    /** Audio that sings the part perfectly: a sine per note, silence elsewhere. */
    const ideal = (seconds = 16): Wav => {
        const samples = new Float32Array(Math.round(seconds * SAMPLE_RATE));
        for (const note of expectedNotes(alto)) {
            for (
                let i = Math.round(note.start * SAMPLE_RATE);
                i < Math.min(samples.length, note.end * SAMPLE_RATE);
                i++
            ) {
                samples[i] = 0.1 * Math.sin((2 * Math.PI * note.frequency * i) / SAMPLE_RATE);
            }
        }
        return { sampleRate: SAMPLE_RATE, channels: 1, samples, duration: samples.length / SAMPLE_RATE };
    };
    const span = (wav: Wav, from: number, to: number) =>
        wav.samples.subarray(Math.round(from * SAMPLE_RATE), Math.round(to * SAMPLE_RATE));

    it("passes audio that sings every note and rests", () => {
        expect(checkPartAudio(ideal(), alto)).toEqual([]);
    });

    it("reports a file of the wrong length", () => {
        expect(checkPartAudio(ideal(14), alto)).toEqual([
            "length 14.00 s, expected 16.00 s ± 5%",
            "note at 14.00 s–15.00 s (329.6 Hz): no audio (the file ends at 14.00 s)",
            "note at 15.00 s–16.00 s (329.6 Hz): no audio (the file ends at 14.00 s)",
        ]);
    });

    it("reports a note that is too quiet, or drops out", () => {
        const quiet = ideal();
        span(quiet, 0, 1).forEach((s, i, all) => (all[i] = s * 0.001));
        const dropout = ideal();
        span(dropout, 1.45, 1.55).fill(0);
        expect(checkPartAudio(quiet, alto)).toEqual([
            expect.stringMatching(/^note at 0.00 s–1.00 s .*median level -83/),
            expect.stringMatching(/^note at 0.00 s–1.00 s .*drops to -83/),
        ]);
        expect(checkPartAudio(dropout, alto)).toEqual([
            expect.stringMatching(/^note at 1.00 s–2.00 s .*drops to -Infinity/),
        ]);
    });

    it("reports a note sung a semitone sharp", () => {
        const sharp = ideal();
        const target = expectedNotes(alto)[2];
        span(sharp, target.start, target.end).forEach(
            (_, i, all) => (all[i] = 0.1 * Math.sin((2 * Math.PI * target.frequency * 2 ** (1 / 12) * i) / SAMPLE_RATE))
        );
        expect(checkPartAudio(sharp, alto)).toEqual([
            expect.stringMatching(/^note at 2.00 s–3.00 s .*\(\+100 cents\)/),
        ]);
    });

    it("reports a part with nothing to sing", () => {
        const silent = { events: alto.events.filter((e) => e.type !== "noteOn") };
        expect(checkPartAudio(ideal(), silent)).toEqual(["no sung notes in the part's JSON (no noteOn events)"]);
    });

    it("reports sound during a rest", () => {
        const noisy = ideal();
        span(noisy, 6, 8).forEach((_, i, all) => (all[i] = 0.01 * Math.sin(i)));
        expect(checkPartAudio(noisy, alto)).toEqual([expect.stringMatching(/^rest at 6.00 s–8.00 s: reaches/)]);
    });
});
