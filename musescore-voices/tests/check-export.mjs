// Checks that a WAV file that MuseScore exported from line.musicxml has its notes, sung on their pitches, and silence in
// its rest:  node check-export.mjs <export.wav>
import { readFileSync } from "node:fs";

const bytes = readFileSync(process.argv[2]);
let format;
let audio;
for (let at = 12; at + 8 <= bytes.length; ) {
    const id = bytes.toString("latin1", at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (id === "fmt ") {
        format = { channels: bytes.readUInt16LE(at + 10), rate: bytes.readUInt32LE(at + 12), bits: bytes.readUInt16LE(at + 22) };
    }
    if (id === "data") audio = bytes.subarray(at + 8, Math.min(at + 8 + size, bytes.length));
    at += 8 + size + (size % 2);
}
const { channels, rate, bits } = format;
const width = bits / 8;
const read = (i) => (bits === 32 ? audio.readFloatLE(i * width) : audio.readInt16LE(i * width) / 32768);
const samples = Float64Array.from({ length: Math.floor(audio.length / width / channels) }, (_, i) => read(i * channels));

const loudness = (from, to) => {
    const part = samples.subarray(Math.round(from * rate), Math.round(to * rate));
    return Math.sqrt(part.reduce((sum, s) => sum + s * s, 0) / part.length);
};
/** The MIDI pitch around a time, by autocorrelation. */
const pitchAt = (time) => {
    const from = Math.round((time - 0.04) * rate);
    const to = Math.round((time + 0.04) * rate);
    let best = 0;
    let most = 0;
    for (let lag = Math.floor(rate / 900); lag < rate / 80; lag++) {
        let sum = 0;
        for (let i = from; i < to - lag; i++) sum += samples[i] * samples[i + lag];
        if (sum > most) [most, best] = [sum, lag];
    }
    return best ? 69 + 12 * Math.log2(rate / best / 440) : NaN;
};

// 100 beats a minute: "Cel-e-bra-tion in our town", a half rest, "שָׁלוֹם".
const NOTES = [[0, 67], [0.6, 69], [1.2, 71], [1.8, 72], [2.4, 71], [3, 69], [3.6, 67], [6, 64], [6.6, 67]];
let failures = 0;
const check = (ok, what) => {
    console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
    if (!ok) failures++;
};
for (const [start, pitch] of NOTES) {
    const heard = pitchAt(start + 0.36);
    check(Math.abs(heard - pitch) < 0.7, `${pitch} at ${start} s (heard ${heard.toFixed(2)})`);
}
check(loudness(0.1, 4.6) > 0.01, `the line can be heard (${loudness(0.1, 4.6).toFixed(4)})`);
check(loudness(5.4, 5.9) < loudness(0.1, 4.6) / 20, `the rest is silent (${loudness(5.4, 5.9).toFixed(5)})`);
process.exit(failures ? 1 : 0);
