import { beforeEach, describe, expect, it, vi } from "vitest";

import { createToneWav } from "../oddvoices/fakeOddvoicesClient";
import { GAIN_TIME_CONSTANT_SECONDS, LIMITER_SETTINGS, PlaybackEngine } from "./engine";
import {
    type FakeAudioContext,
    FakeCompressorNode,
    type FakeGainNode,
    fakeContextFactory,
    manualTimer,
} from "./testing/fakeAudioContext";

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

    it("starts from the very beginning even if the context's clock moves while play() schedules", () => {
        const created = fakeContextFactory();
        engine = new PlaybackEngine<string>({
            createContext: (options) => {
                const context = created.create(options) as FakeAudioContext;
                const createBuffer = context.createBuffer.bind(context);
                // A just-created browser context can advance a render quantum mid-call.
                context.createBuffer = (...args) => {
                    context.currentTime += 0.023;
                    return createBuffer(...args);
                };
                return context;
            },
            startTimer: manualTimer().start,
            startDelaySeconds: START_DELAY,
        });
        engine.load("soprano", wav(10));
        engine.load("alto", wav(10));

        engine.play();

        expect(created.context.sources.map((source) => [source.startedAt, source.offset])).toEqual([
            [START_DELAY, 0],
            [START_DELAY, 0],
        ]);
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
            { state: "stopped", duration: 10, mix: new Map() },
            { state: "playing", duration: 10, mix: new Map() },
            { state: "paused", duration: 10, mix: new Map() },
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

    it("reports where each part started, on one timeline after play and seek", () => {
        engine.load("soprano", wav(60));
        engine.load("alto", wav(60));
        expect(engine.partStarts().size).toBe(0);

        engine.play();
        expect(Object.fromEntries(engine.partStarts())).toEqual({
            soprano: { contextTime: START_DELAY, scoreTime: 0 },
            alto: { contextTime: START_DELAY, scoreTime: 0 },
        });

        factory.context.advanceTo(3);
        engine.seek(25);
        for (const start of engine.partStarts().values()) {
            expect(start.contextTime).toBeCloseTo(3 + START_DELAY);
            expect(start.scoreTime).toBeCloseTo(25);
        }

        engine.pause();
        expect(engine.partStarts().size).toBe(0);
    });

    describe("parts replaced while playing", () => {
        /** Score time a source plays at context time `time`: the same for every part on one timeline. */
        const scoreTimeAt = (source: { startedAt?: number; offset: number }, chunkStart: number, time: number) =>
            chunkStart + source.offset + (time - source.startedAt!);

        it("keeps the other parts playing while a part regenerates, then joins it in sync (spec: Voice changed during playback)", () => {
            for (const part of ["soprano", "alto", "tenor"]) engine.load(part, wav(60));
            engine.play();
            const context = factory.context;
            context.advanceTo(START_DELAY + 30);
            timer.tick();
            // Each part now plays its 20–40 chunk with 40–60 scheduled; sources were created part by part.
            const [soprano2040, alto2040, tenor2040] = [1, 3, 5].map((i) => context.sources[i]);
            const [soprano4060, alto4060, tenor4060] = [6, 7, 8].map((i) => context.sources[i]);

            engine.unload("alto"); // regenerating: silent

            expect(engine.state).toBe("playing");
            expect(alto2040.ended && alto4060.ended).toBe(true);
            expect([soprano2040, tenor2040, soprano4060, tenor4060].every((source) => !source.ended)).toBe(true);

            context.advanceTo(START_DELAY + 33);
            const before = context.sources.length;
            engine.load("alto", wav(60));

            const [joined2040, joined4060] = context.sources.slice(before);
            // Alto's 20–40 chunk starts as soon as possible, at the score time the others are at by then.
            const at = joined2040.startedAt!;
            expect(at).toBeCloseTo(context.currentTime + START_DELAY);
            expect(scoreTimeAt(joined2040, 20, at)).toBeCloseTo(scoreTimeAt(soprano2040, 20, at));
            expect(scoreTimeAt(joined2040, 20, at)).toBeCloseTo(33 + START_DELAY);
            // Its next chunk starts exactly where the others' do.
            expect(joined4060.startedAt).toBeCloseTo(soprano4060.startedAt!);
            expect(engine.getPosition()).toBeCloseTo(33);
        });

        it("rejoins a replaced part at the current position even if it is shorter than the position", () => {
            engine.load("soprano", wav(60));
            engine.load("alto", wav(60));
            engine.play();
            factory.context.advanceTo(START_DELAY + 50);
            timer.tick();
            const before = factory.context.sources.length;

            engine.load("alto", wav(20));

            expect(factory.context.sources.length).toBe(before); // nothing of alto is left to play at 0:50
            expect(engine.duration).toBe(60);
            expect(engine.state).toBe("playing");
        });

        it("stops and releases every part when a new score is uploaded (spec: New score uploaded)", () => {
            engine.load("soprano", wav(30));
            engine.load("alto", wav(30));
            engine.play();
            factory.context.advanceTo(START_DELAY + 5);

            engine.reset();

            expect(engine.state).toBe("stopped");
            expect(engine.getPosition()).toBe(0);
            expect(engine.duration).toBe(0);
            expect(engine.has("soprano") || engine.has("alto")).toBe(false);
            expect(factory.context.playingSources).toHaveLength(0);
            expect(timer.running).toBe(0);
        });

        it("plays a new score after a reset in the same audio context", () => {
            engine.load("soprano", wav(30));
            engine.play();
            engine.reset();

            engine.load("bass", wav(10));
            engine.play();

            expect(factory.contexts).toHaveLength(1);
            expect(factory.context.playingSources).toHaveLength(1);
        });
    });

    describe("mix", () => {
        /** Gain node of each playing part, in the order its sources were created: the node they connect to. */
        const partGains = (context: FakeAudioContext) => [
            ...new Set(context.playingSources.map((source) => [...source.outputs][0] as FakeGainNode)),
        ];

        it("ramps gains with setTargetAtTime without stopping sources (spec: Solo one part)", () => {
            for (const part of ["soprano", "alto", "tenor", "bass"]) engine.load(part, wav(30));
            engine.play();
            const context = factory.context;
            context.advanceTo(START_DELAY + 4);
            const playing = context.playingSources.length;
            const [soprano, alto, tenor, bass] = partGains(context);

            engine.setPartMix("alto", { soloed: true });

            expect(context.playingSources).toHaveLength(playing);
            expect([soprano, alto, tenor, bass].map((node) => node.gain.value)).toEqual([0, 1, 0, 0]);
            for (const node of [soprano, tenor, bass]) {
                expect(node.gain.changes).toEqual([
                    { target: 1 },
                    { target: 0, startTime: context.currentTime, timeConstant: GAIN_TIME_CONSTANT_SECONDS },
                ]);
            }
            expect(alto.gain.changes).toEqual([{ target: 1 }]); // unchanged, so not ramped
            expect(GAIN_TIME_CONSTANT_SECONDS * 3).toBeLessThanOrEqual(0.05);
        });

        it("sends every part through one limiter just under full scale on its way to the speakers (L.8)", () => {
            for (const part of ["soprano", "alto", "tenor", "bass"]) engine.load(part, wav(30));
            engine.play();
            const context = factory.context;
            const masters = new Set(partGains(context).map((node) => [...node.outputs][0]));
            expect(masters.size).toBe(1);
            const [master] = masters as Set<FakeGainNode>;
            const [limiter] = [...master.outputs];

            expect(limiter).toBeInstanceOf(FakeCompressorNode);
            expect([...(limiter as FakeCompressorNode).outputs]).toEqual([context.destination]);
            const { threshold, knee, ratio, attack, release } = limiter as FakeCompressorNode;
            expect({
                threshold: threshold.value,
                knee: knee.value,
                ratio: ratio.value,
                attack: attack.value,
                release: release.value,
            }).toEqual(LIMITER_SETTINGS);
            expect(LIMITER_SETTINGS.threshold).toBeLessThan(0);
        });

        it("applies mute and volume to the part only", () => {
            engine.load("soprano", wav(30));
            engine.load("alto", wav(30));
            engine.play();
            const [soprano, alto] = partGains(factory.context);

            engine.setPartMix("soprano", { volume: 0.3 });
            engine.setPartMix("alto", { muted: true });

            expect(soprano.gain.value).toBeCloseTo(0.3);
            expect(alto.gain.value).toBe(0);
            expect(engine.getPartMix("soprano")).toEqual({ volume: 0.3, muted: false, soloed: false });
        });

        it("applies a mix set before the first play when the context is created", () => {
            engine.load("soprano", wav(30));
            engine.load("alto", wav(30));
            engine.setPartMix("alto", { muted: true });

            engine.play();

            const [soprano, alto] = partGains(factory.context);
            expect([soprano.gain.value, alto.gain.value]).toEqual([1, 0]);
            expect(alto.gain.changes).toEqual([{ target: 0 }]); // set directly, before any sound
        });

        it("keeps a part's mix while it regenerates, and clears it for a new score", () => {
            engine.load("soprano", wav(30));
            engine.load("alto", wav(30));
            engine.setPartMix("alto", { soloed: true });
            engine.play();

            engine.unload("alto");
            engine.load("alto", wav(30));

            expect(engine.getPartMix("alto").soloed).toBe(true);
            const gains = partGains(factory.context);
            expect(gains.map((node) => node.gain.value)).toEqual([0, 1]);

            engine.reset();
            expect(engine.getSnapshot().mix.size).toBe(0);
        });

        it("notifies subscribers of mix changes with a new snapshot", () => {
            engine.load("soprano", wav(30));
            const before = engine.getSnapshot();
            const listener = vi.fn();
            engine.subscribe(listener);

            engine.setPartMix("soprano", { muted: true });

            expect(listener).toHaveBeenCalledTimes(1);
            expect(engine.getSnapshot()).not.toBe(before);
            expect(engine.getSnapshot().mix.get("soprano")?.muted).toBe(true);
        });
    });

    describe("starting audio on phones", () => {
        it("sets the audio session to playback before the context starts", () => {
            const order: string[] = [];
            const session = {
                get type() {
                    return "auto";
                },
                set type(value: string) {
                    order.push(`session=${value}`);
                },
            };
            const created = fakeContextFactory();
            engine = new PlaybackEngine<string>({
                createContext: (options) => {
                    order.push("createContext");
                    const context = created.create(options);
                    const resume = context.resume.bind(context);
                    context.resume = () => {
                        order.push("resume");
                        return resume();
                    };
                    return context;
                },
                audioSession: () => session,
                startTimer: manualTimer().start,
            });
            engine.load("soprano", wav(10));

            engine.play();

            expect(order).toEqual(["session=playback", "createContext", "resume"]);
        });

        it("leaves a session already set to playback alone, and plays without the API", () => {
            const set = vi.fn();
            const session = {
                get type() {
                    return "playback";
                },
                set type(value: string) {
                    set(value);
                },
            };
            engine = new PlaybackEngine<string>({
                createContext: fakeContextFactory().create,
                audioSession: () => session,
                startTimer: manualTimer().start,
            });
            engine.load("soprano", wav(10));
            engine.play();
            expect(set).not.toHaveBeenCalled();

            ({ engine } = setUp()); // no navigator.audioSession in jsdom
            engine.load("soprano", wav(10));
            engine.play();
            expect(engine.state).toBe("playing");
        });

        it("keeps playing when setting the session type throws", () => {
            const session = {
                get type() {
                    return "auto";
                },
                set type(_value: string) {
                    throw new TypeError("unsupported type");
                },
            };
            engine = new PlaybackEngine<string>({
                createContext: fakeContextFactory().create,
                audioSession: () => session,
                startTimer: manualTimer().start,
            });
            engine.load("soprano", wav(10));

            engine.play();

            expect(engine.state).toBe("playing");
        });

        it("calls resume() synchronously inside play()", () => {
            engine.load("soprano", wav(10));

            engine.play();

            expect(factory.context.resumeCalls).toBe(1); // no await between the tap and resume()
        });

        it("shows blocked, keeps the place and raises no unhandled error when the browser refuses (spec: Browser refuses to start)", async () => {
            const refusing = fakeContextFactory({ rejectResume: true });
            const refusingTimer = manualTimer();
            engine = new PlaybackEngine<string>({ createContext: refusing.create, startTimer: refusingTimer.start });
            engine.load("soprano", wav(30));
            engine.seek(12);
            const unhandled = vi.fn();
            process.on("unhandledRejection", unhandled);

            engine.play();
            await new Promise((resolve) => setTimeout(resolve, 0));

            process.off("unhandledRejection", unhandled);
            expect(unhandled).not.toHaveBeenCalled();
            expect(engine.state).toBe("blocked");
            expect(engine.getPosition()).toBe(12);
            expect(refusing.context.playingSources).toHaveLength(0);
            expect(refusingTimer.running).toBe(0);
        });

        it("tries again on the next play after being blocked", async () => {
            const refusing = fakeContextFactory({ rejectResume: true });
            engine = new PlaybackEngine<string>({ createContext: refusing.create, startTimer: manualTimer().start });
            engine.load("soprano", wav(30));
            engine.play();
            await Promise.resolve();
            await Promise.resolve();
            expect(engine.state).toBe("blocked");

            engine.play();

            expect(refusing.context.resumeCalls).toBe(2);
            expect(engine.state).toBe("playing");
        });

        it("ignores a refusal that arrives after the user paused", async () => {
            const refusing = fakeContextFactory({ rejectResume: true });
            engine = new PlaybackEngine<string>({ createContext: refusing.create, startTimer: manualTimer().start });
            engine.load("soprano", wav(30));

            engine.play();
            engine.pause();
            await new Promise((resolve) => setTimeout(resolve, 0));

            expect(engine.state).toBe("paused");
        });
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
