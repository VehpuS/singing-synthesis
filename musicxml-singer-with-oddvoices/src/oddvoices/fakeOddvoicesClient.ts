// Fake synthesizer for the browser tests' fast lane (`vite --mode e2e`). vite.config.ts swaps it in
// for oddvoicesClient.ts in that mode only, so no voice files, WebAssembly or worker are needed.
// Each part sings one sine tone at its first target frequency, lasting until its last event, so
// tests can tell parts apart by frequency. Never included in production builds (checked by
// scripts/check-no-fake-client.mjs).

import { OddVoiceJSON, EventType } from "../oddVoiceJSON/oddVoiceHelpers";
import { Voice } from "./oddvoicesUtils";
import type { OddVoicesEngineClient } from "./synthesisClient";

/** Marker string the production build check looks for. Keep it in this file only. */
export const FAKE_SYNTHESIS_MARKER = "__fake_oddvoices_synthesis__";

export const FAKE_SAMPLE_RATE = 22050;

/**
 * While `globalThis[HOLD_SYNTHESIS]` holds a promise, `sing()` waits for it: browser tests hold generation this way
 * (e.g. to scan the generating state; see `e2e/a11y-axe.spec.ts`).
 */
export const HOLD_SYNTHESIS = "__holdFakeSynthesis";

/**
 * While `globalThis[FAIL_INIT]` is true, `init()` rejects, as the real worker does when the WebAssembly module fails to
 * load: browser tests check the app's load error and its Retry this way (`e2e/app-load-failure.spec.ts`).
 */
export const FAIL_INIT = "__failFakeInit";
/**
 * While `globalThis[HOLD_INIT]` holds a promise, `init()` waits for it, as a slow download of the real singer does:
 * browser tests choose a score before the singer is ready this way (`e2e/score-before-singer.spec.ts`).
 */
export const HOLD_INIT = "__holdFakeInit";
const DEFAULT_FREQUENCY = 440;
const AMPLITUDE = 0.3;

/** The tone a part is faked with: its first target frequency, lasting until its last event. */
export const fakeToneForPart = (oddVoiceJson: OddVoiceJSON): { frequency: number; seconds: number } => {
    const firstPitch = oddVoiceJson.events.find(
        (event) =>
            (event.type === EventType.SetTargetFrequency || event.type === EventType.SetFrequencyImmediate) &&
            event.frequency > 0
    );
    const seconds = oddVoiceJson.events.reduce((latest, event) => Math.max(latest, event.time), 0);
    return { frequency: firstPitch?.frequency ?? DEFAULT_FREQUENCY, seconds };
};

/** A mono 16-bit PCM WAV file holding a sine tone. */
export const createToneWav = (
    frequency: number,
    seconds: number,
    sampleRate = FAKE_SAMPLE_RATE,
    amplitude = AMPLITUDE
): Uint8Array => {
    const frames = Math.max(1, Math.round(seconds * sampleRate));
    const dataBytes = frames * 2;
    const buffer = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(buffer);
    const writeAscii = (offset: number, text: string) => {
        for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
    };
    writeAscii(0, "RIFF");
    view.setUint32(4, 36 + dataBytes, true);
    writeAscii(8, "WAVE");
    writeAscii(12, "fmt ");
    view.setUint32(16, 16, true); // fmt chunk size
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // byte rate
    view.setUint16(32, 2, true); // block align
    view.setUint16(34, 16, true); // bits per sample
    writeAscii(36, "data");
    view.setUint32(40, dataBytes, true);
    for (let i = 0; i < frames; i++) {
        const sample = Math.sin((2 * Math.PI * frequency * i) / sampleRate) * amplitude;
        view.setInt16(44 + i * 2, Math.round(sample * 0x7fff), true);
    }
    return new Uint8Array(buffer);
};

/** Drop-in replacement for the real `OddVoicesClient` (same export name, so the build alias can swap it). */
export class OddVoicesClient implements OddVoicesEngineClient {
    private terminated = false;
    readonly marker = FAKE_SYNTHESIS_MARKER;

    private settle<T>(value: () => T): Promise<T> {
        // Resolve asynchronously, like the real worker, so loading states still render.
        return new Promise((resolve, reject) =>
            setTimeout(() => {
                if (this.terminated) return reject(new Error("OddVoices worker terminated"));
                try {
                    resolve(value());
                } catch (error) {
                    reject(error);
                }
            }, 0)
        );
    }

    async init(): Promise<void> {
        await (globalThis as { [HOLD_INIT]?: Promise<void> })[HOLD_INIT];
        return this.settle(() => {
            if ((globalThis as { [FAIL_INIT]?: boolean })[FAIL_INIT]) throw new Error("Fake singer failed to load");
        });
    }

    loadVoice(voice: Voice): Promise<void> {
        void voice;
        return this.settle(() => undefined);
    }

    async sing(oddVoiceJson: OddVoiceJSON, voice: Voice): Promise<Uint8Array> {
        void voice;
        // A browser test can hold every part mid-generation (to check the generating state) by setting this.
        await (globalThis as { [HOLD_SYNTHESIS]?: Promise<void> })[HOLD_SYNTHESIS];
        return this.settle(() => {
            const { frequency, seconds } = fakeToneForPart(oddVoiceJson);
            return createToneWav(frequency, seconds);
        });
    }

    terminate() {
        this.terminated = true;
    }
}
