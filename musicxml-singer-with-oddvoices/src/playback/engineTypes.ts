/**
 * The part of the Web Audio API the playback engine uses. The browser's `AudioContext` provides it; unit tests use
 * a fake with a manual clock (`testing/fakeAudioContext.ts`), since jsdom has no Web Audio.
 */

export interface EngineAudioParam {
    value: number;
    setTargetAtTime(target: number, startTime: number, timeConstant: number): unknown;
    cancelScheduledValues(cancelTime: number): unknown;
}

export interface EngineNode {
    connect(destination: EngineNode | EngineDestination): unknown;
    disconnect(): void;
}

export type EngineDestination = object;

export interface EngineGainNode extends EngineNode {
    readonly gain: EngineAudioParam;
}

/** A `DynamicsCompressorNode`, used as the mix's limiter. */
export interface EngineCompressorNode extends EngineNode {
    readonly threshold: EngineAudioParam;
    readonly knee: EngineAudioParam;
    readonly ratio: EngineAudioParam;
    readonly attack: EngineAudioParam;
    readonly release: EngineAudioParam;
}

export interface EngineBuffer {
    readonly duration: number;
    readonly length: number;
    readonly sampleRate: number;
    copyToChannel(source: Float32Array, channelNumber: number): void;
}

export interface EngineSourceNode extends EngineNode {
    buffer: EngineBuffer | null;
    onended: (() => void) | null;
    start(when?: number, offset?: number): void;
    stop(when?: number): void;
}

export interface EngineContext {
    readonly currentTime: number;
    readonly sampleRate: number;
    readonly state: string;
    readonly destination: EngineDestination;
    createGain(): EngineGainNode;
    createDynamicsCompressor(): EngineCompressorNode;
    createBuffer(numberOfChannels: number, length: number, sampleRate: number): EngineBuffer;
    createBufferSource(): EngineSourceNode;
    resume(): Promise<void>;
    close(): Promise<void>;
}

/** Creates the context on first play. Throws if the browser rejects the requested sample rate. */
export type CreateContext = (options: { sampleRate?: number }) => EngineContext;

/** The Audio Session API (Safari 17+): `type = "playback"` keeps the iOS silent switch from muting the page. */
export interface EngineAudioSession {
    type: string;
}

/** The browser's audio session, where it has one. */
export const browserAudioSession = (): EngineAudioSession | undefined =>
    (globalThis.navigator as (Navigator & { audioSession?: EngineAudioSession }) | undefined)?.audioSession;

/** Starts a repeating timer and returns a function that cancels it. */
export type StartTimer = (callback: () => void, intervalMs: number) => () => void;

export const browserContext: CreateContext = (options) =>
    // The DOM types' `onended` takes an Event; the engine never reads it, so the browser context fits this shape.
    new AudioContext(options) as unknown as EngineContext;

export const browserTimer: StartTimer = (callback, intervalMs) => {
    const id = setInterval(callback, intervalMs);
    return () => clearInterval(id);
};
