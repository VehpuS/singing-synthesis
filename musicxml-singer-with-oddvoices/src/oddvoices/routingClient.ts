import { Voice, voiceEngine } from "./oddvoicesUtils";
import { type PhonemeCache, withPronouncedLyrics } from "./pronouncedLyrics";
import type { OddVoicesEngineClient, SinsyEngineClient, SynthesisClient, SynthesisInput } from "./synthesisClient";

export interface RoutingClientEngines {
    oddvoices: OddVoicesEngineClient;
    /**
     * Makes the Sinsy engine's client. Called on the first use of the Sinsy voice, or of an oddvoices voice on words
     * that aren't English (for their pronunciation), so nobody else downloads it.
     */
    sinsy: () => SinsyEngineClient;
    /**
     * Called when an oddvoices part's non-English words couldn't be pronounced (the Sinsy engine or a dictionary failed
     * to download), so the part was sung with its words as written instead (oddvoices-other-scripts, design Decision 4).
     */
    onPronunciationFailed?: (input: SynthesisInput, error: unknown) => void;
}

/**
 * One `SynthesisClient` over both engines, routing each voice to its engine (openspec/changes/sinsy-wasm-engine,
 * design Decision 5). `loadVoice(Voice.sinsy)` starts the Sinsy engine, so its loading status and Retry work like a
 * voice download: after a failed start, the next `loadVoice` replaces the engine's client with a new one.
 */
export const createRoutingClient = ({
    oddvoices,
    sinsy: createSinsy,
    onPronunciationFailed,
}: RoutingClientEngines): SynthesisClient => {
    let sinsy: SinsyEngineClient | undefined;
    const pronunciations: PhonemeCache = new Map();
    // Inputs whose latest oddvoices sing couldn't get their words' pronunciation (`pronunciationFailed`).
    const unpronounced = new WeakSet<SynthesisInput>();
    let sinsyStart: Promise<void> | undefined;
    let sinsyStartFailed = false;
    let terminated = false;

    const sinsyClient = (): SinsyEngineClient => {
        if (terminated) throw new Error("Sinsy worker terminated");
        if (sinsy && sinsyStartFailed) {
            sinsy.terminate();
            sinsy = undefined;
        }
        if (!sinsy) {
            sinsy = createSinsy();
            sinsyStart = undefined;
            sinsyStartFailed = false;
        }
        return sinsy;
    };

    const startSinsy = (): Promise<void> => {
        const client = sinsyClient();
        if (!sinsyStart) {
            const start = client.init();
            sinsyStart = start;
            start.catch(() => {
                if (sinsyStart === start) sinsyStartFailed = true;
            });
        }
        return sinsyStart;
    };

    return {
        init: () => oddvoices.init(),
        async loadVoice(voice: Voice) {
            if (voiceEngine(voice) === "sinsy") return startSinsy();
            return oddvoices.loadVoice(voice);
        },
        async sing(input: SynthesisInput, voice: Voice) {
            if (voiceEngine(voice) === "sinsy") return sinsyClient().sing(input.uscore);
            let oddVoiceJson = input.oddVoiceJson;
            try {
                oddVoiceJson = await withPronouncedLyrics(
                    input,
                    (language, syllables) => sinsyClient().phonemes(language, syllables),
                    pronunciations
                );
                unpronounced.delete(input);
            } catch (error) {
                // The engine and the dictionaries are fetched again on the next request, so Retry tries again.
                if (terminated) throw error;
                console.warn("Could not get the pronunciation of an oddvoices part's words", error);
                unpronounced.add(input);
                onPronunciationFailed?.(input, error);
            }
            return oddvoices.sing(oddVoiceJson, voice, input.lyricNotes);
        },
        pronunciationFailed: (input) => unpronounced.has(input),
        terminate() {
            terminated = true;
            oddvoices.terminate();
            sinsy?.terminate();
            sinsy = undefined;
        },
    };
};
