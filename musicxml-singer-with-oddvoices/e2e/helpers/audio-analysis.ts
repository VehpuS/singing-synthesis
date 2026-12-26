// Node-side analysis of generated WAV files, judged against the part's oddvoices JSON.
// Design: openspec/changes/e2e-browser-tests/design.md, decision 2. Pure functions, no Playwright, so Vitest tests them.

/**
 * Every threshold the audio checks use, in one place. Tuned against current output in task 3.2; changing one later
 * needs a reason in the pull request.
 */
export const AUDIO_THRESHOLDS = {
    /** RMS window length, in seconds. */
    rmsWindowSeconds: 0.02,
    /** Allowed difference between the WAV length and the part's last event, as a fraction of the latter. */
    lengthTolerance: 0.05,
    /** Fraction of each note, centred, that must be audible (the edges hold attacks, releases and glides). */
    noteCoreFraction: 0.6,
    /**
     * The median RMS window of a note's core must be louder than this, in dBFS. Short and high notes measured down to
     * −46 (parts' medians −27 to −32); the check is for silence, so −55 keeps a margin.
     */
    noteMinDbfs: -55,
    /** No RMS window in a note's core may be quieter than this, in dBFS (catches dropouts; consonants reach −55). */
    noteFloorDbfs: -70,
    /** Only notes at least this long get a pitch check, in seconds. */
    pitchMinNoteSeconds: 0.3,
    /** Allowed error of a note's pitch (median of `pitchReadings` YIN readings across its core), in cents. */
    pitchToleranceCents: 50,
    /** YIN readings per note, evenly spread across its core. */
    pitchReadings: 5,
    /** YIN aperiodicity threshold for pitch readings. */
    yinThreshold: 0.15,
    /**
     * Used only where `yinThreshold` finds no pitch: quiet, breathy high notes (C♯6 in highAhhh) read 0.15–0.3 at the
     * right pitch, while using 0.3 everywhere lets glides into short notes pass as the note's pitch.
     */
    yinFallbackThreshold: 0.3,
    /** Only gaps between notes at least this long get a silence check, in seconds. */
    restMinGapSeconds: 1,
    /** How much quieter than the part's median note RMS the middle of a gap must be, in dB. */
    restBelowMedianDb: 30,
} as const;

// ---------------------------------------------------------------------------------------------------------------
// WAV parsing

export interface Wav {
    sampleRate: number;
    /** Number of channels in the file. */
    channels: number;
    /** Samples mixed down to mono, in [-1, 1]. */
    samples: Float32Array;
    /** Length in seconds. */
    duration: number;
}

interface WavFormat {
    audioFormat: number;
    channels: number;
    sampleRate: number;
    bitsPerSample: number;
}

const WAVE_FORMAT_PCM = 1;
const WAVE_FORMAT_IEEE_FLOAT = 3;
const WAVE_FORMAT_EXTENSIBLE = 0xfffe;

/**
 * Parses a RIFF/WAVE file: integer PCM of 8, 16, 24 or 32 bits, or 32-bit float, plain or WAVE_FORMAT_EXTENSIBLE.
 * Throws on anything else, and on a file shorter than its headers say (a truncated download or write).
 */
export function parseWav(bytes: Uint8Array): Wav {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ascii = (offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length));

    if (bytes.byteLength < 12 || ascii(0, 4) !== "RIFF" || ascii(8, 4) !== "WAVE") {
        throw new Error("Not a WAV file: no RIFF/WAVE header");
    }

    let format: WavFormat | undefined;
    let offset = 12;
    while (offset + 8 <= bytes.byteLength) {
        const id = ascii(offset, 4);
        const size = view.getUint32(offset + 4, true);
        const body = offset + 8;
        if (body + size > bytes.byteLength) {
            throw new Error(`Truncated WAV: "${id}" chunk needs ${size} bytes, ${bytes.byteLength - body} present`);
        }
        if (id === "fmt ") {
            let audioFormat = view.getUint16(body, true);
            if (audioFormat === WAVE_FORMAT_EXTENSIBLE && size >= 26) {
                audioFormat = view.getUint16(body + 24, true); // first two bytes of the sub-format GUID
            }
            format = {
                audioFormat,
                channels: view.getUint16(body + 2, true),
                sampleRate: view.getUint32(body + 4, true),
                bitsPerSample: view.getUint16(body + 14, true),
            };
        } else if (id === "data") {
            if (!format) throw new Error('WAV "data" chunk before "fmt " chunk');
            return decodeSamples(view, body, size, format);
        }
        offset = body + size + (size % 2); // chunks are padded to an even length
    }
    throw new Error('WAV has no "data" chunk');
}

function decodeSamples(view: DataView, start: number, size: number, format: WavFormat): Wav {
    const { channels, sampleRate, bitsPerSample } = format;
    const read = sampleReader(format);
    const bytesPerSample = bitsPerSample / 8;
    const frames = Math.floor(size / (bytesPerSample * channels));
    const samples = new Float32Array(frames);
    for (let frame = 0; frame < frames; frame++) {
        let sum = 0;
        for (let channel = 0; channel < channels; channel++) {
            sum += read(view, start + (frame * channels + channel) * bytesPerSample);
        }
        samples[frame] = sum / channels;
    }
    return { sampleRate, channels, samples, duration: frames / sampleRate };
}

function sampleReader({ audioFormat, bitsPerSample }: WavFormat): (view: DataView, offset: number) => number {
    if (audioFormat === WAVE_FORMAT_IEEE_FLOAT && bitsPerSample === 32) {
        return (view, offset) => view.getFloat32(offset, true);
    }
    if (audioFormat === WAVE_FORMAT_PCM) {
        switch (bitsPerSample) {
            case 8:
                return (view, offset) => (view.getUint8(offset) - 128) / 128;
            case 16:
                return (view, offset) => view.getInt16(offset, true) / 0x8000;
            case 24:
                return (view, offset) => {
                    const value =
                        view.getUint8(offset) | (view.getUint8(offset + 1) << 8) | (view.getInt8(offset + 2) << 16);
                    return value / 0x800000;
                };
            case 32:
                return (view, offset) => view.getInt32(offset, true) / 0x80000000;
        }
    }
    throw new Error(`Unsupported WAV format ${audioFormat} with ${bitsPerSample} bits per sample`);
}

// ---------------------------------------------------------------------------------------------------------------
// Loudness

/** RMS of `samples[start, end)` in dBFS (a full-scale sine reads about −3 dBFS; digital silence reads −Infinity). */
export function rmsDbfs(samples: Float32Array, start = 0, end = samples.length): number {
    const from = Math.max(0, Math.floor(start));
    const to = Math.min(samples.length, Math.floor(end));
    if (to <= from) return -Infinity;
    let sumOfSquares = 0;
    for (let i = from; i < to; i++) sumOfSquares += samples[i] * samples[i];
    return 10 * Math.log10(sumOfSquares / (to - from));
}

export interface RmsWindow {
    /** Start of the window, in seconds. */
    time: number;
    dbfs: number;
}

/** RMS in consecutive windows of `windowSeconds` (the last, shorter window is dropped). */
export function windowedRms(
    { samples, sampleRate }: Pick<Wav, "samples" | "sampleRate">,
    windowSeconds: number = AUDIO_THRESHOLDS.rmsWindowSeconds
): RmsWindow[] {
    const windowLength = Math.max(1, Math.round(windowSeconds * sampleRate));
    const windows: RmsWindow[] = [];
    for (let start = 0; start + windowLength <= samples.length; start += windowLength) {
        windows.push({ time: start / sampleRate, dbfs: rmsDbfs(samples, start, start + windowLength) });
    }
    return windows;
}

/** RMS windows that lie entirely within [from, to) seconds. */
export function rmsBetween(windows: RmsWindow[], from: number, to: number, windowSeconds: number): RmsWindow[] {
    return windows.filter((w) => w.time >= from && w.time + windowSeconds <= to);
}

// ---------------------------------------------------------------------------------------------------------------
// Pitch

export interface YinOptions {
    minHz?: number;
    maxHz?: number;
    /** Cumulative-mean-normalised difference threshold; lower is stricter. */
    threshold?: number;
}

/**
 * Fundamental frequency of `samples` by YIN (de Cheveigné and Kawahara, 2002), with parabolic interpolation.
 * Pass at least two periods of the lowest frequency of interest. Returns undefined when no period is found
 * (silence, noise).
 */
export function yinPitch(
    samples: Float32Array,
    sampleRate: number,
    { minHz = 60, maxHz = 1500, threshold = 0.15 }: YinOptions = {}
): number | undefined {
    const tauMin = Math.max(2, Math.floor(sampleRate / maxHz));
    const tauMax = Math.min(Math.floor(sampleRate / minHz), Math.floor(samples.length / 2));
    if (tauMax <= tauMin) return undefined;
    const length = samples.length - tauMax;

    const normalised = new Float32Array(tauMax + 1);
    normalised[0] = 1;
    let runningSum = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
        let difference = 0;
        for (let i = 0; i < length; i++) {
            const delta = samples[i] - samples[i + tau];
            difference += delta * delta;
        }
        runningSum += difference;
        normalised[tau] = runningSum === 0 ? 1 : (difference * tau) / runningSum;
    }

    let tau = tauMin;
    while (tau <= tauMax && normalised[tau] >= threshold) tau++;
    if (tau > tauMax) return undefined;
    while (tau + 1 <= tauMax && normalised[tau + 1] < normalised[tau]) tau++;

    let refined = tau;
    if (tau > 1 && tau < tauMax) {
        const [before, at, after] = [normalised[tau - 1], normalised[tau], normalised[tau + 1]];
        const denominator = before - 2 * at + after;
        if (denominator !== 0) refined = tau + (before - after) / (2 * denominator);
    }
    return sampleRate / refined;
}

/** Pitch of the `windowSeconds` of audio centred on `time`, by YIN. */
export function pitchAt(
    { samples, sampleRate }: Pick<Wav, "samples" | "sampleRate">,
    time: number,
    windowSeconds = 0.08,
    options?: YinOptions
): number | undefined {
    const half = Math.round((windowSeconds * sampleRate) / 2);
    const centre = Math.round(time * sampleRate);
    return yinPitch(samples.subarray(Math.max(0, centre - half), centre + half), sampleRate, options);
}

/** How much sound there is between two frequencies, over the seconds `from` to `to`, in dB (only differences mean anything). */
export function bandDb(
    { samples, sampleRate }: Pick<Wav, "samples" | "sampleRate">,
    from: number,
    to: number,
    lowHz: number,
    highHz: number
): number {
    const window = samples.subarray(Math.round(from * sampleRate), Math.round(to * sampleRate));
    let energy = 0;
    // One frequency every 1 / length Hz: each is a whole number of periods in the window (a discrete Fourier transform).
    const step = sampleRate / window.length;
    for (let frequency = Math.ceil(lowHz / step) * step; frequency < highHz; frequency += step) {
        const angle = (2 * Math.PI * frequency) / sampleRate;
        let re = 0;
        let im = 0;
        for (let i = 0; i < window.length; i++) {
            const tapered = window[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / window.length));
            re += tapered * Math.cos(angle * i);
            im += tapered * Math.sin(angle * i);
        }
        energy += re * re + im * im;
    }
    return 10 * Math.log10(energy + Number.EPSILON);
}

/** Signed distance from `reference` to `frequency`, in cents. */
export const centsBetween = (frequency: number, reference: number) => 1200 * Math.log2(frequency / reference);

// ---------------------------------------------------------------------------------------------------------------
// Expected notes, from the part's oddvoices JSON

interface OddVoiceEventLike {
    type: string;
    time: number;
    frequency: number;
}

export interface ExpectedNote {
    start: number;
    end: number;
    frequency: number;
}

export interface Gap {
    start: number;
    end: number;
}

/**
 * Sung notes of a part, from its JSON: each `noteOn` starts a note at the frequency last set, and the next `noteOff`
 * or `noteOn` after it ends the note. A frequency change while a note sounds (a melisma: one syllable over several
 * pitches) ends it and starts the next at the new pitch, so each returned note has one pitch.
 */
export function expectedNotes({ events }: { events: OddVoiceEventLike[] }): ExpectedNote[] {
    const notes: ExpectedNote[] = [];
    let frequency = 0;
    let open: { start: number; frequency: number } | undefined;
    const close = (time: number) => {
        if (open && time > open.start) notes.push({ ...open, end: time });
        open = undefined;
    };
    for (const event of events) {
        if (event.type === "setTargetFrequency" || event.type === "setFrequencyImmediate") {
            frequency = event.frequency;
            if (open && event.frequency !== open.frequency) {
                close(event.time);
                open = { start: event.time, frequency };
            }
        } else if (event.type === "noteOn") {
            close(event.time);
            open = { start: event.time, frequency };
        } else if (event.type === "noteOff") {
            close(event.time);
        }
    }
    return notes;
}

/** End of the part: its last event's time. */
export const expectedLength = ({ events }: { events: OddVoiceEventLike[] }) =>
    events.reduce((latest, event) => Math.max(latest, event.time), 0);

/** Gaps between consecutive notes of at least `minSeconds`. */
export function gapsBetween(notes: ExpectedNote[], minSeconds: number = AUDIO_THRESHOLDS.restMinGapSeconds): Gap[] {
    const gaps: Gap[] = [];
    for (let i = 1; i < notes.length; i++) {
        const gap = { start: notes[i - 1].end, end: notes[i].start };
        if (gap.end - gap.start >= minSeconds) gaps.push(gap);
    }
    return gaps;
}

// ---------------------------------------------------------------------------------------------------------------
// The check the full lane runs on every generated part

const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : NaN;
};

/** The middle `fraction` of [start, end). */
const core = ({ start, end }: { start: number; end: number }, fraction: number) => {
    const margin = ((end - start) * (1 - fraction)) / 2;
    return { start: start + margin, end: end - margin };
};

const at = (seconds: number) => `${seconds.toFixed(2)} s`;

/**
 * Judges a part's generated audio against its JSON (design decision 2) and returns the problems found, empty when it
 * passes: length within tolerance; each note's core audible (median and floor); each note of at least
 * `pitchMinNoteSeconds` at its pitch; the middle of each long gap well below the part's median note level.
 */
export function checkPartAudio(
    wav: Wav,
    json: { events: OddVoiceEventLike[] },
    thresholds: typeof AUDIO_THRESHOLDS = AUDIO_THRESHOLDS
): string[] {
    const problems: string[] = [];
    const length = expectedLength(json);
    if (Math.abs(wav.duration - length) > length * thresholds.lengthTolerance) {
        problems.push(`length ${at(wav.duration)}, expected ${at(length)} ± ${thresholds.lengthTolerance * 100}%`);
    }

    const windows = windowedRms(wav, thresholds.rmsWindowSeconds);
    const notes = expectedNotes(json);
    if (notes.length === 0) problems.push("no sung notes in the part's JSON (no noteOn events)");
    const noteLevels: number[] = [];
    for (const note of notes) {
        const { start, end } = core(note, thresholds.noteCoreFraction);
        const label = `note at ${at(note.start)}–${at(note.end)} (${note.frequency.toFixed(1)} Hz)`;
        const levels = rmsBetween(windows, start, end, thresholds.rmsWindowSeconds).map((w) => w.dbfs);
        if (levels.length === 0) {
            problems.push(`${label}: no audio (the file ends at ${at(wav.duration)})`);
            continue;
        }
        const level = median(levels);
        noteLevels.push(level);
        if (level < thresholds.noteMinDbfs) {
            problems.push(`${label}: median level ${level.toFixed(1)} dBFS, expected ≥ ${thresholds.noteMinDbfs}`);
        }
        const quietest = Math.min(...levels);
        if (quietest < thresholds.noteFloorDbfs) {
            problems.push(`${label}: drops to ${quietest.toFixed(1)} dBFS, expected ≥ ${thresholds.noteFloorDbfs}`);
        }
        if (note.end - note.start >= thresholds.pitchMinNoteSeconds) {
            const readings = Array.from({ length: thresholds.pitchReadings }, (_, i) => {
                const time = start + ((i + 0.5) * (end - start)) / thresholds.pitchReadings;
                return (
                    pitchAt(wav, time, undefined, { threshold: thresholds.yinThreshold }) ??
                    pitchAt(wav, time, undefined, { threshold: thresholds.yinFallbackThreshold })
                );
            }).filter((p): p is number => p !== undefined);
            if (readings.length === 0) {
                problems.push(`${label}: no pitch found`);
            } else {
                const cents = centsBetween(median(readings), note.frequency);
                if (Math.abs(cents) > thresholds.pitchToleranceCents) {
                    problems.push(
                        `${label}: sung at ${median(readings).toFixed(1)} Hz (${cents > 0 ? "+" : ""}${Math.round(cents)} cents), expected ±${thresholds.pitchToleranceCents}`
                    );
                }
            }
        }
    }

    const partLevel = median(noteLevels);
    for (const gap of gapsBetween(notes, thresholds.restMinGapSeconds)) {
        const { start, end } = core(gap, thresholds.noteCoreFraction);
        const loudest = Math.max(...rmsBetween(windows, start, end, thresholds.rmsWindowSeconds).map((w) => w.dbfs));
        if (loudest > partLevel - thresholds.restBelowMedianDb) {
            problems.push(
                `rest at ${at(gap.start)}–${at(gap.end)}: reaches ${loudest.toFixed(1)} dBFS, expected ≥ ${thresholds.restBelowMedianDb} dB below the notes' ${partLevel.toFixed(1)}`
            );
        }
    }
    return problems;
}
