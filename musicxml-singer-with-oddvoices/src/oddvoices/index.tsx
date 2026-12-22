import React from "react";
import { some, values } from "lodash";

import { Voice } from "./oddvoicesUtils";
import { OddVoicesClient } from "./oddvoicesClient";
import { SinsyClient } from "../sinsy/sinsyClient";
import { createRoutingClient } from "./routingClient";
import type { SynthesisClient, SynthesisInput } from "./synthesisClient";

type VoiceStatus = "loading" | "loaded" | "error";

/** Voice downloaded as soon as the app starts; other voices are fetched only when a part uses them. */
export const DEFAULT_VOICE = Voice.air;

export const useOddVoicesApp = () => {
    const clientRef = React.useRef<SynthesisClient | null>(null);
    const [isLoadingApp, setIsLoadingApp] = React.useState(true);
    // The singer (the WebAssembly module) failed to start; `retryApp` starts it again.
    const [appLoadFailed, setAppLoadFailed] = React.useState(false);
    const [appAttempt, setAppAttempt] = React.useState(0);
    const [voiceStatus, setVoiceStatus] = React.useState<Partial<Record<Voice, VoiceStatus>>>({});

    const loadedVoices = React.useRef(new Set<Voice>());

    const trackVoice = React.useCallback((voice: Voice, promise: Promise<void>): Promise<void> => {
        setVoiceStatus((prev) => (prev[voice] === "loaded" ? prev : { ...prev, [voice]: "loading" }));
        promise.then(
            () => {
                loadedVoices.current.add(voice);
                setVoiceStatus((prev) => ({ ...prev, [voice]: "loaded" }));
            },
            () => setVoiceStatus((prev) => ({ ...prev, [voice]: "error" }))
        );
        return promise;
    }, []);

    React.useEffect(() => {
        // The Sinsy engine starts only when a part first uses its voice.
        const client = createRoutingClient({ oddvoices: new OddVoicesClient(), sinsy: () => new SinsyClient() });
        clientRef.current = client;
        loadedVoices.current.clear();
        let cancelled = false;
        client
            .init()
            .then(() => !cancelled && setIsLoadingApp(false))
            .catch((e) => {
                // Cleanup terminates the client, which rejects init(); that is not a failure.
                if (cancelled) return;
                console.error("Failed to initialize OddVoices", e);
                // isLoadingApp stays true: the app is not usable until a retry succeeds.
                setAppLoadFailed(true);
            });
        // Start downloading the default voice in parallel with module initialization.
        trackVoice(DEFAULT_VOICE, client.loadVoice(DEFAULT_VOICE)).catch((e) => {
            if (!cancelled) console.error(e);
        });
        return () => {
            cancelled = true;
            client.terminate();
            if (clientRef.current === client) {
                clientRef.current = null;
            }
        };
    }, [trackVoice, appAttempt]);

    /** Start the singer again after it failed to load (a new worker, and the default voice with it). */
    const retryApp = React.useCallback(() => {
        setAppLoadFailed(false);
        setVoiceStatus({});
        setAppAttempt((attempt) => attempt + 1);
    }, []);

    /** Synthesize audio off the main thread. Rejects if the app was unmounted or synthesis failed. */
    const generateVoice = React.useCallback(
        (input: SynthesisInput, voice: Voice = DEFAULT_VOICE): Promise<Uint8Array> => {
            const client = clientRef.current;
            if (!client) {
                return Promise.reject(new Error("OddVoice app not initialized"));
            }
            // Requests run in order in the worker, so sing() waits for the voice to load.
            // Loading is tracked separately so a failed synthesis isn't reported as a voice error.
            if (!loadedVoices.current.has(voice)) {
                trackVoice(voice, client.loadVoice(voice)).catch(() => undefined);
            }
            return client.sing(input, voice);
        },
        [trackVoice]
    );

    /** Whether the latest oddvoices sing of `input` couldn't get its words' pronunciation (`SynthesisClient`). */
    const pronunciationFailed = React.useCallback(
        (input: SynthesisInput) => clientRef.current?.pronunciationFailed(input) ?? false,
        []
    );

    /**
     * Forget the voices that failed to load, and load the default voice again if it was one of them. Other voices
     * load again when a part asks for them (re-request those parts after calling this).
     */
    const retryFailedVoices = React.useCallback(() => {
        const client = clientRef.current;
        setVoiceStatus((prev) => {
            const next = { ...prev };
            for (const [voice, status] of Object.entries(prev)) {
                if (status === "error") delete next[voice as Voice];
            }
            return next;
        });
        if (client && voiceStatus[DEFAULT_VOICE] === "error") {
            trackVoice(DEFAULT_VOICE, client.loadVoice(DEFAULT_VOICE)).catch(() => undefined);
        }
    }, [trackVoice, voiceStatus]);

    const statuses = values(voiceStatus);
    return {
        isLoadingApp,
        appLoadFailed,
        retryApp,
        isLoadingVoice: some(statuses, (status) => status === "loading"),
        voiceLoadingFailed: some(statuses, (status) => status === "error"),
        /** Voices whose last load failed. */
        failedVoices: (Object.keys(voiceStatus) as Voice[]).filter((voice) => voiceStatus[voice] === "error"),
        retryFailedVoices,
        generateVoice,
        pronunciationFailed,
    };
};
