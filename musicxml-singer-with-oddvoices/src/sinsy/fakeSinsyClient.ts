// Fake Sinsy engine for the browser tests' fast lane (`vite --mode e2e`). vite.config.ts swaps it in for sinsyClient.ts
// in that mode only, as it does fakeOddvoicesClient.ts for the oddvoices client, so no WebAssembly or worker is
// needed. A part sings one sine tone at its first note's pitch, lasting as long as its uscore. It downloads the
// language's dictionary as the real worker does, so the browser tests see the same requests. Never included in
// production builds (scripts/check-no-fake-client.mjs looks for the same marker).

import {
    FAKE_SAMPLE_RATE,
    FAKE_SYNTHESIS_MARKER,
    FAIL_INIT,
    HOLD_SYNTHESIS,
    createToneWav,
} from "../oddvoices/fakeOddvoicesClient";
import type { SinsyEngineClient } from "../oddvoices/synthesisClient";
import { TICKS_PER_SECOND } from "../sinsyInput/constants";

const DEFAULT_MIDI = 69;

/**
 * Quieter than the fake oddvoices tone (0.3), so a part switched to Sinsy plays different bytes, as it does with the
 * real engines; otherwise both fakes would sing the same tone for the same part.
 */
export const FAKE_SINSY_AMPLITUDE = 0.2;

/**
 * Every fake Sinsy client logs what it is asked to do ("start", "init", "sing", "phonemes") to `globalThis[SINSY_CALLS]`,
 * so browser tests can check that Sinsy is not started before a part needs it.
 */
export const SINSY_CALLS = "__fakeSinsyCalls";

const logCall = (call: "start" | "init" | "sing" | "phonemes") => {
    const holder = globalThis as { [SINSY_CALLS]?: string[] };
    (holder[SINSY_CALLS] ??= []).push(call);
};

/** The tone a part is faked with: its first note's pitch, lasting the uscore's total length. */
export const fakeToneForUscore = (uscore: string): { frequency: number; seconds: number } => {
    let ticks = 0;
    let midi: number | undefined;
    for (const line of uscore.split("\n")) {
        const [kind, length, , pitch] = line.trim().split(/\s+/);
        if (kind !== "note" && kind !== "rest") continue;
        ticks += Number(length) || 0;
        if (kind === "note" && midi === undefined) midi = Number(pitch);
    }
    return { frequency: 440 * 2 ** (((midi ?? DEFAULT_MIDI) - 69) / 12), seconds: ticks / TICKS_PER_SECOND };
};

/** What the fake answers for every syllable's pronunciation: "la", one vowel, as the real engine's answers have. */
export const FAKE_PHONEMES = "l|ˈa";

/** Drop-in replacement for the real `SinsyClient` (same export name, so the build alias can swap it). */
export class SinsyClient implements SinsyEngineClient {
    private terminated = false;
    readonly marker = FAKE_SYNTHESIS_MARKER;

    constructor() {
        logCall("start");
    }

    private settle<T>(value: () => T): Promise<T> {
        // Resolve asynchronously, like the real worker, so loading states still render.
        return new Promise((resolve, reject) =>
            setTimeout(() => {
                if (this.terminated) return reject(new Error("Sinsy worker terminated"));
                try {
                    resolve(value());
                } catch (error) {
                    reject(error);
                }
            }, 0)
        );
    }

    init(): Promise<void> {
        logCall("init");
        return this.settle(() => {
            if ((globalThis as { [FAIL_INIT]?: boolean })[FAIL_INIT]) throw new Error("Fake Sinsy failed to load");
        });
    }

    async sing(uscore: string): Promise<Uint8Array> {
        logCall("sing");
        await (globalThis as { [HOLD_SYNTHESIS]?: Promise<void> })[HOLD_SYNTHESIS];
        // Like the real engine: an unknown language or a failed download fails the part. Imported here, not at the
        // top, because the browser tests import this file in Node, where Vite's import.meta.glob does not exist.
        const { loadDictionary, voicesOfUscore } = await import("./sinsyDictionaryAssets");
        await Promise.all(voicesOfUscore(uscore).map((voice) => loadDictionary(voice)));
        return this.settle(() => {
            const { frequency, seconds } = fakeToneForUscore(uscore);
            return createToneWav(frequency, seconds, FAKE_SAMPLE_RATE, FAKE_SINSY_AMPLITUDE);
        });
    }

    async phonemes(voice: string, syllables: readonly string[]): Promise<string[]> {
        logCall("phonemes");
        // Downloads the dictionary as the real worker does (see sing).
        const { loadDictionary } = await import("./sinsyDictionaryAssets");
        await loadDictionary(voice);
        return this.settle(() => syllables.map(() => FAKE_PHONEMES));
    }

    terminate() {
        this.terminated = true;
    }
}
