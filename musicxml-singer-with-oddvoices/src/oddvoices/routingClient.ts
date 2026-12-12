import { Voice, voiceEngine } from "./oddvoicesUtils";
import type { OddVoicesEngineClient, SinsyEngineClient, SynthesisClient, SynthesisInput } from "./synthesisClient";

export interface RoutingClientEngines {
    oddvoices: OddVoicesEngineClient;
    /** Makes the Sinsy engine's client. Called on the first use of the Sinsy voice, so nobody else downloads it. */
    sinsy: () => SinsyEngineClient;
}

/**
 * One `SynthesisClient` over both engines, routing each voice to its engine (openspec/changes/sinsy-wasm-engine,
 * design Decision 5). `loadVoice(Voice.sinsy)` starts the Sinsy engine, so its loading status and Retry work like a
 * voice download: after a failed start, the next `loadVoice` replaces the engine's client with a new one.
 */
export const createRoutingClient = ({ oddvoices, sinsy: createSinsy }: RoutingClientEngines): SynthesisClient => {
    let sinsy: SinsyEngineClient | undefined;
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
            return oddvoices.sing(input.oddVoiceJson, voice);
        },
        terminate() {
            terminated = true;
            oddvoices.terminate();
            sinsy?.terminate();
            sinsy = undefined;
        },
    };
};
