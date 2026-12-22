import type {
    CreateContext,
    EngineAudioParam,
    EngineBuffer,
    EngineCompressorNode,
    EngineContext,
    EngineDestination,
    EngineGainNode,
    EngineNode,
    EngineSourceNode,
    StartTimer,
} from "../engineTypes";

/** One `setTargetAtTime` call, or a direct `value` assignment (`startTime` undefined). */
export interface ParamChange {
    target: number;
    startTime?: number;
    timeConstant?: number;
}

export class FakeParam implements EngineAudioParam {
    readonly changes: ParamChange[] = [];
    private current: number;

    constructor(initial: number) {
        this.current = initial;
    }

    get value() {
        return this.current;
    }

    set value(value: number) {
        this.current = value;
        this.changes.push({ target: value });
    }

    setTargetAtTime(target: number, startTime: number, timeConstant: number) {
        // The fake jumps straight to the target; tests read `changes` for the ramp itself.
        this.current = target;
        this.changes.push({ target, startTime, timeConstant });
    }

    cancelScheduledValues() {}
}

abstract class FakeNode implements EngineNode {
    readonly outputs = new Set<EngineNode | EngineDestination>();

    constructor(readonly context: FakeAudioContext) {}

    connect(destination: EngineNode | EngineDestination) {
        this.outputs.add(destination);
        return destination;
    }

    disconnect() {
        this.outputs.clear();
    }
}

export class FakeGainNode extends FakeNode implements EngineGainNode {
    readonly gain = new FakeParam(1);
}

/** Starts with the Web Audio defaults. */
export class FakeCompressorNode extends FakeNode implements EngineCompressorNode {
    readonly threshold = new FakeParam(-24);
    readonly knee = new FakeParam(30);
    readonly ratio = new FakeParam(12);
    readonly attack = new FakeParam(0.003);
    readonly release = new FakeParam(0.25);
}

export class FakeBuffer implements EngineBuffer {
    readonly channels: Float32Array[];

    constructor(
        numberOfChannels: number,
        readonly length: number,
        readonly sampleRate: number
    ) {
        this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
    }

    get duration() {
        return this.length / this.sampleRate;
    }

    copyToChannel(source: Float32Array, channelNumber: number) {
        this.channels[channelNumber].set(source.subarray(0, this.length));
    }
}

export class FakeSourceNode extends FakeNode implements EngineSourceNode {
    buffer: FakeBuffer | null = null;
    onended: (() => void) | null = null;
    startedAt?: number;
    offset = 0;
    stoppedAt?: number;
    ended = false;

    start(when = 0, offset = 0) {
        if (this.startedAt !== undefined) throw new Error("InvalidStateError: start() called twice");
        this.startedAt = when;
        this.offset = offset;
        this.context.sources.push(this);
    }

    stop(when?: number) {
        this.stoppedAt = when ?? this.context.currentTime;
        if (this.stoppedAt <= this.context.currentTime) this.end();
    }

    /** Context time at which this source stops making sound. */
    get endTime() {
        const natural = (this.startedAt ?? 0) + ((this.buffer?.duration ?? 0) - this.offset);
        return Math.min(natural, this.stoppedAt ?? Infinity);
    }

    end() {
        if (this.ended) return;
        this.ended = true;
        this.onended?.();
    }
}

export interface FakeContextOptions {
    /** Rates `createContext` accepts; any other requested rate throws like a browser's NotSupportedError. */
    supportedRates?: number[];
    /** Rate used when no rate is requested. */
    defaultRate?: number;
    /** Make `resume()` reject, like a browser that refuses to start audio outside a user gesture. */
    rejectResume?: boolean;
}

export class FakeAudioContext implements EngineContext {
    readonly destination = { kind: "destination" };
    readonly sources: FakeSourceNode[] = [];
    readonly buffers: FakeBuffer[] = [];
    state: "suspended" | "running" | "closed" = "suspended";
    currentTime = 0;
    resumeCalls = 0;

    constructor(
        readonly sampleRate: number,
        private readonly options: FakeContextOptions = {}
    ) {}

    createGain() {
        return new FakeGainNode(this);
    }

    createDynamicsCompressor() {
        return new FakeCompressorNode(this);
    }

    createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
        const buffer = new FakeBuffer(numberOfChannels, length, sampleRate);
        this.buffers.push(buffer);
        return buffer;
    }

    createBufferSource() {
        return new FakeSourceNode(this);
    }

    resume() {
        this.resumeCalls++;
        if (this.options.rejectResume) {
            return Promise.reject(new DOMException("The request is not allowed", "NotAllowedError"));
        }
        this.state = "running";
        return Promise.resolve();
    }

    close() {
        this.state = "closed";
        return Promise.resolve();
    }

    /** Sources that have started and not ended. */
    get playingSources() {
        return this.sources.filter((source) => !source.ended);
    }

    /** Moves the clock and ends every source whose sound is over, as the audio thread would. */
    advanceTo(time: number) {
        this.currentTime = time;
        for (const source of this.sources) {
            if (!source.ended && source.endTime <= time) source.end();
        }
    }
}

/** A `CreateContext` that records the contexts it creates. */
export function fakeContextFactory(options: FakeContextOptions = {}) {
    const contexts: FakeAudioContext[] = [];
    const requests: { sampleRate?: number }[] = [];
    const create: CreateContext = ({ sampleRate }) => {
        requests.push({ sampleRate });
        if (sampleRate !== undefined && options.supportedRates && !options.supportedRates.includes(sampleRate)) {
            throw new DOMException(`The sample rate ${sampleRate} is not supported`, "NotSupportedError");
        }
        const context = new FakeAudioContext(sampleRate ?? options.defaultRate ?? 48000, options);
        contexts.push(context);
        return context;
    };
    return {
        create,
        contexts,
        requests,
        get context() {
            return contexts[contexts.length - 1];
        },
    };
}

/** A `StartTimer` whose callbacks run only when the test calls `tick()`. */
export function manualTimer() {
    const callbacks = new Set<() => void>();
    const start: StartTimer = (callback) => {
        callbacks.add(callback);
        return () => callbacks.delete(callback);
    };
    return {
        start,
        get running() {
            return callbacks.size;
        },
        tick() {
            for (const callback of [...callbacks]) callback();
        },
    };
}
