import { beforeEach, describe, expect, it } from "vitest";

import { createToneWav } from "../oddvoices/fakeOddvoicesClient";
import { PlaybackEngine } from "./engine";
import { type FakeAudioContext, fakeContextFactory, manualTimer } from "./testing/fakeAudioContext";

// A low rate keeps the generated WAVs small; the engine works in frames, so the rate does not matter otherwise.
const RATE = 1000;
const START_DELAY = 0.05;

const wav = (seconds: number, rate = RATE) => createToneWav(440, seconds, rate);

function setUp(options: { supportedRates?: number[] } = {}) {
    const factory = fakeContextFactory({ defaultRate: 44100, ...options });
    const timer = manualTimer();
    const engine = new PlaybackEngine<string>({
        createContext: factory.create,
        startTimer: timer.start,
        startDelaySeconds: START_DELAY,
    });
    return { engine, factory, timer };
}

/** Start time, start offset and buffer length of every source the context has started, in order. */
const starts = (context: FakeAudioContext) =>
    context.sources.map((source) => ({ when: source.startedAt, offset: source.offset, length: source.buffer!.length }));

describe("PlaybackEngine", () => {
    let engine: PlaybackEngine<string>;
    let factory: ReturnType<typeof fakeContextFactory>;
    let timer: ReturnType<typeof manualTimer>;

    beforeEach(() => {
        ({ engine, factory, timer } = setUp());
    });

    it("loads parts and reports the longest as the score length", () => {
        engine.load("soprano", wav(30));
        engine.load("bass", wav(45));

        expect(engine.duration).toBe(45);
        expect(engine.state).toBe("stopped");
        expect(engine.getPosition()).toBe(0);
    });

    it("creates the audio context on the first play, at the WAVs' sample rate", () => {
        engine.load("soprano", wav(5));
        expect(factory.contexts).toHaveLength(0);

        engine.play();

        expect(factory.requests).toEqual([{ sampleRate: RATE }]);
        expect(factory.context.resumeCalls).toBe(1);
        expect(engine.state).toBe("playing");
    });

    it("starts every part's first chunk at the same context time (spec: All parts start together)", () => {
        for (const part of ["soprano", "alto", "tenor", "bass"]) engine.load(part, wav(10));

        engine.play();
        const context = factory.context;

        expect(context.sources).toHaveLength(4);
        expect(new Set(context.sources.map((source) => source.startedAt))).toEqual(new Set([START_DELAY]));
        expect(context.sources.every((source) => source.offset === 0)).toBe(true);
    });

    it("advances the shared position with the audio clock", () => {
        engine.load("soprano", wav(10));
        engine.play();

        factory.context.advanceTo(START_DELAY + 2.5);

        expect(engine.getPosition()).toBeCloseTo(2.5);
    });

    it("splits parts into 20 s chunks and keeps 40 s scheduled ahead", () => {
        engine.load("soprano", wav(100));
        engine.play();
        const context = factory.context;

        // Chunks starting before 0 + 40 s: 0–20 and 20–40.
        expect(starts(context)).toEqual([
            { when: START_DELAY, offset: 0, length: 20 * RATE },
            { when: START_DELAY + 20, offset: 0, length: 20 * RATE },
        ]);

        context.advanceTo(START_DELAY + 1);
        timer.tick();
        expect(context.sources).toHaveLength(3); // 40–60 now starts before 1 + 40 s
        expect(context.sources[2].startedAt).toBeCloseTo(START_DELAY + 40);

        context.advanceTo(START_DELAY + 25);
        timer.tick();
        expect(context.playingSources).toHaveLength(3); // the first chunk ended and was released
        expect(context.sources[3].startedAt).toBeCloseTo(START_DELAY + 60);
    });

    it("makes the last chunk only as long as what is left of the part", () => {
        engine.load("soprano", wav(25));
        engine.play();

        expect(factory.context.sources.map((source) => source.buffer!.length)).toEqual([20 * RATE, 5 * RATE]);
    });

    it("restarts every part at one offset when seeking (spec: Seeking keeps parts together)", () => {
        engine.load("soprano", wav(60));
        engine.load("alto", wav(60));
        engine.play();
        const context = factory.context;
        context.advanceTo(10);
        const before = context.sources.length;

        engine.seek(42);

        expect(context.sources.slice(0, before).every((source) => source.ended)).toBe(true);
        const restarted = context.sources.slice(before);
        // Each part: chunk 40–60 started 2 s in (no chunk starts before 82 s other than that one).
        expect(restarted.map((source) => [source.startedAt, source.offset])).toEqual([
            [10 + START_DELAY, 2],
            [10 + START_DELAY, 2],
        ]);
        expect(engine.getPosition()).toBe(42);
        context.advanceTo(10 + START_DELAY + 1);
        expect(engine.getPosition()).toBeCloseTo(43);
    });

    it("seeks within 0 and the score length", () => {
        engine.load("soprano", wav(30));

        engine.seek(-5);
        expect(engine.getPosition()).toBe(0);
        engine.seek(99);
        expect(engine.getPosition()).toBe(30);
    });

    it("keeps the position across pause and resume (spec: Pause and resume keep the position)", () => {
        engine.load("soprano", wav(120));
        engine.load("alto", wav(120));
        engine.play();
        const context = factory.context;
        context.advanceTo(START_DELAY + 65);

        engine.pause();

        expect(engine.state).toBe("paused");
        expect(engine.getPosition()).toBeCloseTo(65);
        expect(context.playingSources).toHaveLength(0);
        expect(timer.running).toBe(0);

        context.advanceTo(100);
        const before = context.sources.length;
        engine.play();

        // Each part resumes inside its 60–80 s chunk, 5 s in; later chunks follow on the same timeline.
        const resumed = context.sources.slice(before).filter((source) => source.offset > 0);
        expect(resumed.map((source) => [source.startedAt, source.offset])).toEqual([
            [100 + START_DELAY, expect.closeTo(5)],
            [100 + START_DELAY, expect.closeTo(5)],
        ]);
        expect(context.sources.slice(before).every((source) => source.startedAt! >= 100 + START_DELAY)).toBe(true);
    });

    it("stops at the end of the score and returns to the start (spec: Reaching the end)", () => {
        engine.load("soprano", wav(10));
        engine.load("alto", wav(12));
        engine.play();

        factory.context.advanceTo(START_DELAY + 12);
        timer.tick();

        expect(engine.state).toBe("stopped");
        expect(engine.getPosition()).toBe(0);
        expect(timer.running).toBe(0);
    });

    it("stop halts every part and returns to 0:00", () => {
        engine.load("soprano", wav(30));
        engine.play();
        factory.context.advanceTo(START_DELAY + 7);

        engine.stop();

        expect(engine.state).toBe("stopped");
        expect(engine.getPosition()).toBe(0);
        expect(factory.context.playingSources).toHaveLength(0);
    });

    it("notifies subscribers when the state or length changes", () => {
        const snapshots: unknown[] = [];
        engine.subscribe(() => snapshots.push(engine.getSnapshot()));

        engine.load("soprano", wav(10));
        engine.play();
        engine.pause();

        expect(snapshots).toEqual([
            { state: "stopped", duration: 10 },
            { state: "playing", duration: 10 },
            { state: "paused", duration: 10 },
        ]);
    });

    it("does nothing on play with no parts", () => {
        engine.play();

        expect(engine.state).toBe("stopped");
        expect(factory.contexts).toHaveLength(0);
    });

    it("plays each part from one full-length buffer when the browser rejects the WAV rate", () => {
        ({ engine, factory, timer } = setUp({ supportedRates: [44100, 48000] }));
        engine.load("soprano", wav(50));
        engine.load("alto", wav(50));

        engine.play();

        expect(factory.requests).toEqual([{ sampleRate: RATE }, {}]);
        expect(factory.context.sampleRate).toBe(44100);
        expect(starts(factory.context)).toEqual([
            { when: START_DELAY, offset: 0, length: 50 * RATE },
            { when: START_DELAY, offset: 0, length: 50 * RATE },
        ]);
    });

    it("rejects bytes that are not a WAV without changing the loaded parts", () => {
        engine.load("soprano", wav(10));

        expect(() => engine.load("soprano", new Uint8Array([1, 2, 3]))).toThrow(/WAV/);
        expect(engine.has("soprano")).toBe(true);
        expect(engine.duration).toBe(10);
    });

    it("releases every part and closes the context on dispose", () => {
        engine.load("soprano", wav(10));
        engine.play();

        engine.dispose();

        expect(engine.duration).toBe(0);
        expect(engine.has("soprano")).toBe(false);
        expect(factory.context.state).toBe("closed");
    });
});
