import type { Page } from "@playwright/test";

// Hears what the page plays. Design: openspec/changes/e2e-browser-tests/design.md, decision 3.
//
// Installed before the app loads, the probe taps every sound path into a bus per AudioContext, and records, every
// 50 ms, the RMS and the level at each target frequency (Goertzel, Hann window), stamped with the page's
// `performance.now()`:
// - media elements: `HTMLMediaElement.prototype.play` is wrapped so each playing element's `captureStream()` feeds
//   one probe AudioContext (Chromium and Firefox; WebKit has no `captureStream` on media elements), through a gain
//   node that follows the element's `muted` and `volume` (the capture is taken before they apply);
// - Web Audio: `AudioNode.prototype.connect` is wrapped so a connection to an `AudioDestinationNode` is also made to
//   that context's bus, and disconnecting it from the destination also disconnects it from the bus.
// Playback itself is unchanged: the probe only listens.

export const PROBE_FRAME_MS = 50;

export type ProbePath = "media" | "webaudio";

export interface ProbeFrame {
    /** Which path the frame was heard on. */
    path: ProbePath;
    /** Page time (`performance.now()`, ms) at the start of the frame. */
    time: number;
    /** RMS of the frame in dBFS. */
    rms: number;
    /** Level at each target frequency in dBFS (a sine of amplitude A reads 20·log10(A/√2)), keyed by frequency. */
    tones: Record<string, number>;
}

export interface ProbeOptions {
    /** Frequencies (Hz) to measure in every frame. */
    frequencies: number[];
}

interface ProbeApi {
    frames: ProbeFrame[];
    errors: string[];
    clear(): void;
}

declare global {
    interface Window {
        __outputProbe?: ProbeApi;
        __nextClickAt?: number;
    }
}

/** Installs the probe in `page` for every document it loads from now on. Call before `page.goto`. */
export async function installOutputProbe(page: Page, options: ProbeOptions) {
    await page.addInitScript(probeScript, {
        ...options,
        frameMs: PROBE_FRAME_MS,
    });
}

/** Frames recorded so far, optionally only those starting at or after `since` (page ms). */
export async function readProbe(page: Page, since = -Infinity): Promise<ProbeFrame[]> {
    return page.evaluate((from) => {
        const probe = window.__outputProbe;
        if (!probe) throw new Error("Output probe not installed: call installOutputProbe before page.goto");
        if (probe.errors.length) throw new Error(`Output probe failed: ${probe.errors.join("; ")}`);
        return probe.frames.filter((frame) => frame.time >= from);
    }, since);
}

/** The page's current time (`performance.now()`, ms), to compare with frame times. */
export const pageNow = (page: Page) => page.evaluate(() => performance.now());

/**
 * Records the page time of the next click anywhere in the page and returns a reader for it. Time a response from the
 * click itself, not from before a Playwright action: the action's own checks and input dispatch can take a few hundred
 * milliseconds on a busy machine (WebKit in CI especially), which would count against the app.
 */
export async function recordNextClick(page: Page): Promise<() => Promise<number>> {
    await page.evaluate(() => {
        window.__nextClickAt = undefined;
        document.addEventListener("click", () => (window.__nextClickAt = performance.now()), {
            capture: true,
            once: true,
        });
    });
    return async () => {
        const clickedAt = await page.evaluate(() => window.__nextClickAt);
        if (clickedAt === undefined) throw new Error("No click was recorded in the page.");
        return clickedAt;
    };
}

/** Drops the frames recorded so far. */
export const clearProbe = (page: Page) => page.evaluate(() => window.__outputProbe?.clear());

/** The first frame louder than `minDbfs`, or undefined. */
export const firstSound = (frames: ProbeFrame[], minDbfs = -50) => frames.find((frame) => frame.rms > minDbfs);

/** Whether `frequency` is at least `minDbfs` in a frame. */
export const hasTone = (frame: ProbeFrame, frequency: number, minDbfs = -40) =>
    (frame.tones[String(frequency)] ?? -Infinity) >= minDbfs;

// Runs in the page, so it must be self-contained: Playwright sends its source text.
function probeScript({ frequencies, frameMs }: ProbeOptions & { frameMs: number }) {
    const frames: ProbeFrame[] = [];
    const errors: string[] = [];
    window.__outputProbe = { frames, errors, clear: () => void frames.splice(0) };

    const originalConnect = AudioNode.prototype.connect as (this: AudioNode, ...args: unknown[]) => unknown;
    const buses = new WeakMap<BaseAudioContext, AudioNode>();

    const dbfs = (power: number) => (power > 0 ? 10 * Math.log10(power) : -Infinity);

    // A bus per context: a gain node feeding a ScriptProcessor that analyses 50 ms frames. The processor must reach
    // the destination to run, so it does so through a muted gain node.
    function busFor(context: BaseAudioContext, path: ProbePath): AudioNode {
        const existing = buses.get(context);
        if (existing) return existing;
        const bus = context.createGain();
        const processor = context.createScriptProcessor(1024, 1, 1);
        const mute = context.createGain();
        mute.gain.value = 0;
        originalConnect.call(bus, processor);
        originalConnect.call(processor, mute);
        originalConnect.call(mute, context.destination);

        const frameLength = Math.round((frameMs / 1000) * context.sampleRate);
        const hann = Float32Array.from(
            { length: frameLength },
            (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frameLength - 1))
        );
        const coefficients = frequencies.map((f) => 2 * Math.cos((2 * Math.PI * f) / context.sampleRate));
        const pending = new Float32Array(frameLength);
        let filled = 0;

        processor.onaudioprocess = (event) => {
            const input = event.inputBuffer.getChannelData(0);
            // Page time at which the first sample of this buffer was heard (approximately: the callback runs ahead
            // of output by about one buffer, which the 300 ms checks allow for).
            const bufferStart = performance.now() - (input.length / context.sampleRate) * 1000;
            for (let i = 0; i < input.length; i++) {
                pending[filled++] = input[i];
                if (filled < frameLength) continue;
                filled = 0;
                let sumOfSquares = 0;
                for (let n = 0; n < frameLength; n++) sumOfSquares += pending[n] * pending[n];
                const tones: Record<string, number> = {};
                frequencies.forEach((frequency, k) => {
                    let s1 = 0;
                    let s2 = 0;
                    for (let n = 0; n < frameLength; n++) {
                        const s = pending[n] * hann[n] + coefficients[k] * s1 - s2;
                        s2 = s1;
                        s1 = s;
                    }
                    const magnitude = Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - coefficients[k] * s1 * s2));
                    const amplitude = (4 * magnitude) / frameLength; // Hann coherent gain is 1/2
                    tones[String(frequency)] = dbfs((amplitude * amplitude) / 2);
                });
                const frameEnd = bufferStart + ((i + 1) / context.sampleRate) * 1000;
                frames.push({
                    path,
                    time: frameEnd - frameMs,
                    rms: dbfs(sumOfSquares / frameLength),
                    tones,
                });
            }
        };
        buses.set(context, bus);
        return bus;
    }

    // Web Audio path.
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
        const result = originalConnect.apply(this, args);
        const [target] = args;
        if (target instanceof AudioDestinationNode) {
            try {
                originalConnect.call(this, busFor(this.context, "webaudio"));
            } catch (error) {
                errors.push(`webaudio tap: ${String(error)}`);
            }
        }
        return result;
    } as typeof AudioNode.prototype.connect;

    // Disconnecting from the destination (or from everything) also stops the tap.
    const originalDisconnect = AudioNode.prototype.disconnect as (this: AudioNode, ...args: unknown[]) => void;
    AudioNode.prototype.disconnect = function (this: AudioNode, ...args: unknown[]) {
        originalDisconnect.apply(this, args);
        const [target] = args;
        const bus = buses.get(this.context);
        if (bus && target instanceof AudioDestinationNode) {
            try {
                originalDisconnect.call(this, bus);
            } catch {
                // Was not connected to the bus.
            }
        }
    } as typeof AudioNode.prototype.disconnect;

    // Media element path.
    let mediaContext: AudioContext | undefined;
    const tapped = new WeakMap<HTMLMediaElement, { trackId: string; source: AudioNode; follow: () => void }>();
    const tap = (element: HTMLMediaElement) => {
        const capture = (element as HTMLMediaElement & { captureStream?: () => MediaStream }).captureStream;
        if (!capture || !mediaContext) return;
        const stream = capture.call(element);
        const [track] = stream.getAudioTracks();
        if (!track || tapped.get(element)?.trackId === track.id) return;
        tapped.get(element)?.source.disconnect();
        const source = mediaContext.createMediaStreamSource(new MediaStream([track]));
        // The capture is taken before the element's muted and volume apply, so a gain node applies them.
        const level = mediaContext.createGain();
        const follow = () => (level.gain.value = element.muted ? 0 : element.volume);
        follow();
        if (!tapped.has(element)) element.addEventListener("volumechange", () => tapped.get(element)?.follow());
        originalConnect.call(source, level);
        originalConnect.call(level, busFor(mediaContext, "media"));
        tapped.set(element, { trackId: track.id, source, follow });
    };
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
        try {
            // Created inside play(), so within the user's gesture, like the app's own audio.
            mediaContext ??= new AudioContext();
            void mediaContext.resume();
            this.addEventListener(
                "playing",
                () => {
                    try {
                        tap(this);
                    } catch (error) {
                        errors.push(`media tap: ${String(error)}`);
                    }
                },
                { once: true }
            );
        } catch (error) {
            errors.push(`media probe: ${String(error)}`);
        }
        return originalPlay.call(this);
    };
}
