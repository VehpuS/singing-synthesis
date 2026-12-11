/**
 * Reads the 16-bit PCM WAV files oddvoices writes, without copying their samples, so the playback engine can turn
 * one stretch at a time into Web Audio buffers (design.md Decision 2).
 */

export interface WavPcm {
    sampleRate: number;
    channels: number;
    /** Number of sample frames (one sample per channel each). */
    frames: number;
    /** Interleaved samples. A view on the input bytes when they are 2-byte aligned, otherwise a copy. */
    samples: Int16Array;
}

export class WavError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "WavError";
    }
}

const WAVE_FORMAT_PCM = 1;
const WAVE_FORMAT_EXTENSIBLE = 0xfffe;
const BYTES_PER_SAMPLE = 2;

/**
 * Parses a RIFF/WAVE file of 16-bit integer PCM, in any chunk order and with any extra chunks.
 * Throws a `WavError` for anything else, and for a file shorter than its headers say.
 */
export function readWav(bytes: Uint8Array): WavPcm {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ascii = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));

    if (bytes.byteLength < 12 || ascii(0) !== "RIFF" || ascii(8) !== "WAVE") {
        throw new WavError("Not a WAV file: it has no RIFF/WAVE header.");
    }

    let format: { channels: number; sampleRate: number } | undefined;
    let data: { start: number; size: number } | undefined;
    let offset = 12;
    while (offset + 8 <= bytes.byteLength && !(format && data)) {
        const id = ascii(offset);
        const size = view.getUint32(offset + 4, true);
        const body = offset + 8;
        if (body + size > bytes.byteLength) {
            throw new WavError(
                `The WAV file is truncated: its "${id}" chunk needs ${size} bytes but only ${bytes.byteLength - body} are present.`
            );
        }
        if (id === "fmt ") {
            if (size < 16) throw new WavError(`The WAV "fmt " chunk is too short (${size} bytes).`);
            let audioFormat = view.getUint16(body, true);
            if (audioFormat === WAVE_FORMAT_EXTENSIBLE && size >= 26) {
                audioFormat = view.getUint16(body + 24, true); // first two bytes of the sub-format GUID
            }
            const channels = view.getUint16(body + 2, true);
            const sampleRate = view.getUint32(body + 4, true);
            const bitsPerSample = view.getUint16(body + 14, true);
            if (audioFormat !== WAVE_FORMAT_PCM || bitsPerSample !== 16) {
                throw new WavError(
                    `Unsupported WAV format ${audioFormat} with ${bitsPerSample} bits per sample: only 16-bit PCM can be played.`
                );
            }
            if (channels < 1 || sampleRate < 1) {
                throw new WavError(`Invalid WAV format: ${channels} channels at ${sampleRate} Hz.`);
            }
            format = { channels, sampleRate };
        } else if (id === "data") {
            data = { start: body, size };
        }
        offset = body + size + (size % 2); // chunks are padded to an even length
    }

    if (!format) throw new WavError('The WAV file has no "fmt " chunk.');
    if (!data) throw new WavError('The WAV file has no "data" chunk.');

    const frames = Math.floor(data.size / (BYTES_PER_SAMPLE * format.channels));
    const sampleCount = frames * format.channels;
    const byteOffset = bytes.byteOffset + data.start;
    const samples =
        byteOffset % BYTES_PER_SAMPLE === 0
            ? new Int16Array(bytes.buffer, byteOffset, sampleCount)
            : int16Copy(view, data.start, sampleCount);

    return { ...format, frames, samples };
}

/** Typed arrays need aligned offsets; an odd offset (a sliced input) falls back to a copy. */
function int16Copy(view: DataView, start: number, count: number): Int16Array {
    const samples = new Int16Array(count);
    for (let i = 0; i < count; i++) samples[i] = view.getInt16(start + i * BYTES_PER_SAMPLE, true);
    return samples;
}

/**
 * Converts `frameCount` frames from `startFrame` to one Float32Array per channel in [-1, 1), the layout
 * `AudioBuffer.copyToChannel` takes. Frames past the end of the file are left silent (zero), so the last chunk of a
 * part can be a full chunk.
 */
export function pcmToFloat32(wav: WavPcm, startFrame: number, frameCount: number): Float32Array[] {
    const { channels, samples } = wav;
    const output = Array.from({ length: channels }, () => new Float32Array(frameCount));
    const first = Math.max(0, startFrame);
    const last = Math.min(wav.frames, startFrame + frameCount);
    for (let frame = first; frame < last; frame++) {
        const target = frame - startFrame;
        for (let channel = 0; channel < channels; channel++) {
            output[channel][target] = samples[frame * channels + channel] / 0x8000;
        }
    }
    return output;
}

/** Length of the audio in seconds. */
export const wavDuration = (wav: WavPcm) => wav.frames / wav.sampleRate;
