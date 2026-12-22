import {
    type CreateContext,
    type EngineAudioSession,
    type EngineContext,
    type EngineGainNode,
    type EngineSourceNode,
    type StartTimer,
    browserAudioSession,
    browserContext,
    browserTimer,
} from "./engineTypes";
import { DEFAULT_PART_MIX, type PartMix, effectiveGains } from "./mix";
import { type WavPcm, pcmToFloat32, readWav, wavDuration } from "./wav";

/**
 * Plays every part of a score together on one Web Audio clock (design.md Decisions 1–3).
 *
 * Each part's WAV stays as the bytes synthesis produced; the engine turns 20 s of it at a time into an `AudioBuffer`
 * and keeps 40 s scheduled ahead. Every part's chunks are placed on the same timeline, so all parts start, seek and
 * end together. Framework-free: React reads it through `subscribe` / `getSnapshot`.
 */

/** `blocked`: the browser refused to start audio; the next play (a new tap) tries again from the same position. */
export type PlaybackState = "stopped" | "playing" | "paused" | "blocked";

export interface PlaybackSnapshot<Id = string> {
    state: PlaybackState;
    /** Length of the longest loaded part, in seconds. */
    duration: number;
    /** Mixer settings per part id; kept while a part regenerates, cleared by `reset()`. */
    mix: ReadonlyMap<Id, PartMix>;
}

export interface PlaybackEngineOptions {
    createContext?: CreateContext;
    /** The audio session to set to "playback" before audio starts; defaults to `navigator.audioSession`. */
    audioSession?: () => EngineAudioSession | undefined;
    startTimer?: StartTimer;
    chunkSeconds?: number;
    lookaheadSeconds?: number;
    /** How often the scheduler tops up the lookahead and checks for the end of the score. */
    tickMs?: number;
    /** Delay between a play/seek and the moment every part starts, so all start() calls land in time. */
    startDelaySeconds?: number;
}

interface Part {
    /** The WAV as loaded (not copied): `wav.samples` is a view on it. */
    bytes: Uint8Array;
    wav: WavPcm;
    gain: EngineGainNode | null;
    /** Frames per chunk; the whole part when its rate differs from the context's (no resampling seams). */
    chunkFrames: number;
    /** Index of the next chunk to schedule while playing. */
    nextChunk: number;
    /** Gain last applied to `gain`, to ramp only parts whose gain changes. */
    appliedGain: number;
    /** The first source started since the last play, seek or join: when, and from which score time. */
    firstStart: PartStart | null;
    sources: Set<EngineSourceNode>;
}

/** Where a part's playback began: context time `contextTime` plays score time `scoreTime`. */
export interface PartStart {
    contextTime: number;
    scoreTime: number;
}

export const DEFAULT_CHUNK_SECONDS = 20;
export const DEFAULT_LOOKAHEAD_SECONDS = 40;
const DEFAULT_TICK_MS = 250;
const DEFAULT_START_DELAY_SECONDS = 0.05;
/**
 * The limiter between the mix and the speakers (sinsy-languages L.8): the parts are added with no headroom, and four
 * parts singing together can peak at more than twice full scale, which the browser clips. A compressor with a high
 * ratio and no knee just under full scale leaves anything quieter alone and holds the peaks down. The Web Audio
 * compressor adds a fixed make-up gain of about +0.6 dB at these settings.
 */
export const LIMITER_SETTINGS = {
    /** dBFS */
    threshold: -1,
    /** dB */
    knee: 0,
    ratio: 20,
    /** seconds */
    attack: 0.003,
    /** seconds */
    release: 0.25,
} as const;

/** Gain changes approach their target with this time constant: 95% there after 3τ = 45 ms (spec: within 50 ms). */
export const GAIN_TIME_CONSTANT_SECONDS = 0.015;

export class PlaybackEngine<Id = string> {
    private readonly createContext: CreateContext;
    private readonly audioSession: () => EngineAudioSession | undefined;
    private readonly startTimer: StartTimer;
    private readonly chunkSeconds: number;
    private readonly lookaheadSeconds: number;
    private readonly tickMs: number;
    private readonly startDelaySeconds: number;

    private readonly parts = new Map<Id, Part>();
    private readonly listeners = new Set<() => void>();
    private context: EngineContext | null = null;
    private master: EngineGainNode | null = null;
    private stopTimer: (() => void) | null = null;

    /** Counts plays, so a late refusal of an earlier play's resume() is ignored. */
    private playAttempt = 0;
    private snapshot: PlaybackSnapshot<Id> = { state: "stopped", duration: 0, mix: new Map() };
    /** Score position at `startTime` while playing; the position itself while stopped or paused. */
    private offset = 0;
    /** Context time at which `offset` plays. */
    private startTime = 0;

    constructor(options: PlaybackEngineOptions = {}) {
        this.createContext = options.createContext ?? browserContext;
        this.audioSession = options.audioSession ?? browserAudioSession;
        this.startTimer = options.startTimer ?? browserTimer;
        this.chunkSeconds = options.chunkSeconds ?? DEFAULT_CHUNK_SECONDS;
        this.lookaheadSeconds = options.lookaheadSeconds ?? DEFAULT_LOOKAHEAD_SECONDS;
        this.tickMs = options.tickMs ?? DEFAULT_TICK_MS;
        this.startDelaySeconds = options.startDelaySeconds ?? DEFAULT_START_DELAY_SECONDS;
    }

    // --- React adapter surface ---------------------------------------------------------------------------------

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    };

    getSnapshot = () => this.snapshot;

    get state() {
        return this.snapshot.state;
    }

    get duration() {
        return this.snapshot.duration;
    }

    /** Current score position in seconds. */
    getPosition(): number {
        if (this.snapshot.state !== "playing" || !this.context) return this.offset;
        const elapsed = Math.max(0, this.context.currentTime - this.startTime);
        return Math.min(this.offset + elapsed, this.snapshot.duration);
    }

    // --- Parts -------------------------------------------------------------------------------------------------

    /**
     * Adds or replaces a part. While playing, the part joins at the current position, in step with the others.
     * Throws a `WavError` if the bytes are not a playable WAV, leaving the parts as they were.
     */
    load(id: Id, wavBytes: Uint8Array) {
        const wav = readWav(wavBytes);
        this.unloadPart(id);
        const part: Part = {
            bytes: wavBytes,
            wav,
            gain: null,
            chunkFrames: 0,
            nextChunk: 0,
            appliedGain: 1,
            firstStart: null,
            sources: new Set(),
        };
        this.parts.set(id, part);
        if (this.context) this.connectPart(part);
        this.updateDuration();
        this.applyGains();
        if (this.snapshot.state === "playing") {
            part.nextChunk = this.chunkAt(part, this.getPosition());
            part.firstStart = null;
            this.scheduleAhead();
        }
    }

    /** Removes a part; the others keep playing. Its mixer settings are kept for when it is loaded again. */
    unload(id: Id) {
        if (this.unloadPart(id)) {
            this.updateDuration();
            this.applyGains();
        }
    }

    /** Changes a part's volume, mute or solo without restarting playback; other parts follow solo changes. */
    setPartMix(id: Id, change: Partial<PartMix>) {
        const mix = new Map(this.snapshot.mix);
        mix.set(id, { ...(mix.get(id) ?? DEFAULT_PART_MIX), ...change });
        this.snapshot = { ...this.snapshot, mix };
        this.applyGains();
        this.emit();
    }

    getPartMix(id: Id): PartMix {
        return this.snapshot.mix.get(id) ?? DEFAULT_PART_MIX;
    }

    /** Stops playback and releases every part, as for a new score. The audio context is kept for reuse. */
    reset() {
        this.stop();
        for (const id of [...this.parts.keys()]) this.unloadPart(id);
        this.updateDuration();
        if (this.snapshot.mix.size) {
            this.snapshot = { ...this.snapshot, mix: new Map() };
            this.emit();
        }
    }

    has(id: Id) {
        return this.parts.has(id);
    }

    /** Ids of the loaded parts, in load order. */
    partIds(): Id[] {
        return [...this.parts.keys()];
    }

    /** The WAV bytes a part plays, as loaded. */
    loadedBytes(id: Id): Uint8Array | undefined {
        return this.parts.get(id)?.bytes;
    }

    /** Each playing part's start since the last play, seek or join; all parts share one timeline. */
    partStarts(): Map<Id, PartStart> {
        const starts = new Map<Id, PartStart>();
        for (const [id, part] of this.parts) if (part.firstStart) starts.set(id, part.firstStart);
        return starts;
    }

    /** The gain a part plays at now, after mute and solo. */
    effectiveGain(id: Id): number | undefined {
        return this.parts.get(id)?.appliedGain;
    }

    /** The audio context's state, or undefined before the first play. */
    get contextState(): string | undefined {
        return this.context?.state;
    }

    // --- Transport ---------------------------------------------------------------------------------------------

    /**
     * Starts every part from the current position. Call it directly from the tap or key handler: the audio session
     * is set and `resume()` is called synchronously, before anything is awaited, as iOS requires.
     */
    play() {
        if (this.snapshot.state === "playing" || this.parts.size === 0) return;
        this.requestPlaybackSession();
        const context = this.ensureContext();
        const attempt = ++this.playAttempt;
        context.resume().then(
            () => undefined,
            () => {
                // Refused (no user gesture, or the device would not start audio): show it, keep the place.
                if (attempt === this.playAttempt && this.snapshot.state === "playing") this.block();
            }
        );
        if (this.offset >= this.snapshot.duration) this.offset = 0;
        this.startAll(this.offset);
        this.stopTimer = this.startTimer(() => this.tick(), this.tickMs);
        this.setState("playing");
    }

    pause() {
        if (this.snapshot.state === "blocked") {
            this.setState("paused");
            return;
        }
        if (this.snapshot.state !== "playing") return;
        this.offset = this.getPosition();
        this.halt();
        this.setState("paused");
    }

    stop() {
        if (this.snapshot.state === "playing") this.halt();
        this.offset = 0;
        this.setState("stopped");
    }

    /** Moves the shared position; while playing, every part continues from there at the same instant. */
    seek(seconds: number) {
        const target = Math.min(Math.max(0, seconds), this.snapshot.duration);
        if (this.snapshot.state === "playing") {
            this.stopAllSources();
            this.startAll(target);
        } else {
            this.offset = target;
        }
        this.emit();
    }

    /** Releases every part and the audio context. */
    dispose() {
        this.reset();
        void this.context?.close();
        this.context = null;
        this.master = null;
    }

    // --- Internals ---------------------------------------------------------------------------------------------

    private requestPlaybackSession() {
        const session = this.audioSession();
        if (!session || session.type === "playback") return;
        try {
            session.type = "playback";
        } catch {
            // An unknown type throws in some versions; the page then plays with the default session.
        }
    }

    private block() {
        this.offset = this.getPosition();
        this.halt();
        this.setState("blocked");
    }

    private ensureContext(): EngineContext {
        if (this.context) return this.context;
        // At the WAVs' own rate, chunk seams fall on exact frames; if the browser refuses that rate, it picks one
        // and every part plays from one full-length buffer instead (more memory, no resampled seams).
        const rate = this.parts.values().next().value?.wav.sampleRate;
        let context: EngineContext;
        try {
            context = this.createContext({ sampleRate: rate });
        } catch {
            context = this.createContext({});
        }
        this.context = context;
        const limiter = context.createDynamicsCompressor();
        for (const [name, value] of Object.entries(LIMITER_SETTINGS)) {
            limiter[name as keyof typeof LIMITER_SETTINGS].value = value;
        }
        limiter.connect(context.destination);
        this.master = context.createGain();
        this.master.connect(limiter);
        for (const part of this.parts.values()) this.connectPart(part);
        this.applyGains();
        return context;
    }

    private connectPart(part: Part) {
        const context = this.context!;
        part.gain = context.createGain();
        part.gain.gain.value = part.appliedGain;
        part.gain.connect(this.master!);
        part.chunkFrames =
            part.wav.sampleRate === context.sampleRate
                ? Math.max(1, Math.round(this.chunkSeconds * part.wav.sampleRate))
                : part.wav.frames;
    }

    private unloadPart(id: Id): boolean {
        const part = this.parts.get(id);
        if (!part) return false;
        this.stopSources(part);
        part.gain?.disconnect();
        this.parts.delete(id);
        return true;
    }

    /** Starts every part at score position `position`, all at the same context time. */
    private startAll(position: number) {
        const context = this.context!;
        this.offset = position;
        this.startTime = context.currentTime + this.startDelaySeconds;
        for (const part of this.parts.values()) {
            part.nextChunk = this.chunkAt(part, position);
            part.firstStart = null;
        }
        // From the start time itself: a just-created context's clock can move during this call, and "now + delay"
        // would then clip the first few milliseconds.
        this.scheduleAhead(this.startTime);
    }

    /** Index of the chunk of `part` that holds score position `position`. */
    private chunkAt(part: Part, position: number) {
        return Math.floor((position * part.wav.sampleRate) / part.chunkFrames);
    }

    /**
     * Schedules each part's chunks that begin before the lookahead horizon. A chunk whose moment is before `notBefore`
     * starts at `notBefore`, partway in (default: as soon as possible).
     */
    private scheduleAhead(notBefore = this.context!.currentTime + this.startDelaySeconds) {
        const horizon = this.getPosition() + this.lookaheadSeconds;
        for (const part of this.parts.values()) {
            while (part.nextChunk * part.chunkFrames < part.wav.frames) {
                const chunkStart = (part.nextChunk * part.chunkFrames) / part.wav.sampleRate;
                if (chunkStart >= horizon) break;
                this.scheduleChunk(part, part.nextChunk, notBefore);
                part.nextChunk++;
            }
        }
    }

    private scheduleChunk(part: Part, index: number, notBefore: number) {
        const context = this.context!;
        const { wav, chunkFrames } = part;
        const firstFrame = index * chunkFrames;
        const frameCount = Math.min(chunkFrames, wav.frames - firstFrame);
        const buffer = context.createBuffer(wav.channels, frameCount, wav.sampleRate);
        pcmToFloat32(wav, firstFrame, frameCount).forEach((channel, i) => buffer.copyToChannel(channel, i));

        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(part.gain!);
        source.onended = () => {
            source.disconnect();
            part.sources.delete(source);
        };

        // Where the chunk sits on the shared timeline. If that moment has passed (the play/seek position is inside
        // the chunk, or the part joined mid-play), start it as soon as possible, partway in, still on the timeline.
        const chunkStart = firstFrame / wav.sampleRate;
        const when = this.startTime + (chunkStart - this.offset);
        const [startAt, startOffset] = when >= notBefore ? [when, 0] : [notBefore, notBefore - when];
        source.start(startAt, startOffset);
        part.firstStart ??= { contextTime: startAt, scoreTime: chunkStart + startOffset };
        part.sources.add(source);
    }

    /**
     * Sets each part's gain from the mix rules. Before the context exists, or for a part that is not playing yet, the
     * value is stored and set directly when its gain node is created; otherwise it ramps.
     */
    private applyGains() {
        const mixes = new Map([...this.parts.keys()].map((id) => [id, this.getPartMix(id)]));
        for (const [id, target] of effectiveGains(mixes)) {
            const part = this.parts.get(id)!;
            if (target === part.appliedGain) continue;
            part.appliedGain = target;
            if (!part.gain || !this.context) continue;
            part.gain.gain.cancelScheduledValues(this.context.currentTime);
            part.gain.gain.setTargetAtTime(target, this.context.currentTime, GAIN_TIME_CONSTANT_SECONDS);
        }
    }

    private tick() {
        if (this.snapshot.state !== "playing") return;
        if (this.getPosition() >= this.snapshot.duration) {
            this.stop();
            return;
        }
        this.scheduleAhead();
    }

    private halt() {
        this.stopTimer?.();
        this.stopTimer = null;
        this.stopAllSources();
    }

    private stopAllSources() {
        for (const part of this.parts.values()) this.stopSources(part);
    }

    private stopSources(part: Part) {
        for (const source of part.sources) {
            source.onended = null;
            try {
                source.stop();
            } catch {
                // Already stopped.
            }
            source.disconnect();
        }
        part.sources.clear();
        part.firstStart = null;
    }

    private updateDuration() {
        const duration = Math.max(0, ...[...this.parts.values()].map((part) => wavDuration(part.wav)));
        if (duration === this.snapshot.duration) return;
        this.snapshot = { ...this.snapshot, duration };
        this.offset = Math.min(this.offset, duration);
        this.emit();
    }

    private setState(state: PlaybackState) {
        if (state === this.snapshot.state) return;
        this.snapshot = { ...this.snapshot, state };
        this.emit();
    }

    private emit() {
        for (const listener of [...this.listeners]) listener();
    }
}
