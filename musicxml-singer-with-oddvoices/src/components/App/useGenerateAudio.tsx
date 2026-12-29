import React from "react";
import { isEqual } from "lodash";

import { DEFAULT_VOICE, useOddVoicesApp } from "../../oddvoices";
import { Voice, voiceEngine } from "../../oddvoices/oddvoicesUtils";
import type { SynthesisInput } from "../../oddvoices/synthesisClient";
import { pronunciationKey } from "../../oddvoices/pronouncedLyrics";

interface PartRequest {
    input: SynthesisInput;
    voice: Voice;
}

/**
 * Whether two inputs sing the same in a voice: each engine reads only its own input, so new oddvoices events leave a
 * Sinsy part as it is. oddvoices also reads the uscore's syllables and languages when its words aren't English
 * (oddvoices-other-scripts), so another lyrics language sings an oddvoices part again, but another uscore with the
 * same syllables does not.
 */
const isSameInput = (a: SynthesisInput, b: SynthesisInput, voice: Voice) =>
    voiceEngine(voice) === "sinsy"
        ? a.uscore === b.uscore
        : isEqual(a.oddVoiceJson, b.oddVoiceJson) &&
          isEqual(a.lyricNotes, b.lyricNotes) &&
          pronunciationKey(a.uscore) === pronunciationKey(b.uscore);

/** Why a part's latest generation failed. Its previous audio, if any, is kept. */
export interface PartGenerationError {
    /** The voice that was asked for. */
    voice: Voice;
    /** The voice of the audio the part still has, if it has any. */
    voiceInUse?: Voice;
    message: string;
}

export type GenerateAudioResult = { ok: true } | { ok: false; error: PartGenerationError } | { ok: "skipped" };

export const useGenerateAudio = () => {
    const {
        isLoadingApp,
        appLoadFailed,
        retryApp,
        isLoadingVoice,
        voiceLoadingFailed,
        failedVoices,
        retryFailedVoices,
        generateVoice,
        pronunciationFailed,
    } = useOddVoicesApp();

    const [audioOutputs, setAudioOutputs] = React.useState<Uint8Array[]>([]);
    // The latest input requested for each part. Used to skip duplicate requests and to drop
    // results that were superseded (e.g. lyrics edited or voice changed) while being generated.
    const latestRequests = React.useRef<Array<PartRequest | undefined>>([]);
    // The request whose audio each part currently has.
    const shownRequests = React.useRef<Array<PartRequest | undefined>>([]);
    // The request that failed for each part, while that failure is the part's latest outcome (for `retryPart`).
    const failedRequests = React.useRef<Array<PartRequest | undefined>>([]);
    const [partErrors, setPartErrors] = React.useState<Array<PartGenerationError | undefined>>([]);
    // Parts whose audio was sung by oddvoices without their non-English words' pronunciation, which couldn't be
    // fetched (oddvoices-other-scripts, design Decision 4); `retryPronunciation` sings them again.
    const [pronunciationFailures, setPronunciationFailures] = React.useState<boolean[]>([]);
    const setPronunciationFailure = React.useCallback((splitIndex: number, failed: boolean) => {
        setPronunciationFailures((prev) => {
            if (!!prev[splitIndex] === failed) return prev;
            const next = [...prev];
            next[splitIndex] = failed;
            return next;
        });
    }, []);
    // Parts that have audio and are generating new audio for it (lyrics edited or voice changed).
    const [regeneratingParts, setRegeneratingParts] = React.useState<boolean[]>([]);
    const setRegenerating = React.useCallback((splitIndex: number, regenerating: boolean) => {
        setRegeneratingParts((prev) => {
            if (!!prev[splitIndex] === regenerating) return prev;
            const next = [...prev];
            next[splitIndex] = regenerating;
            return next;
        });
    }, []);
    const setPartError = React.useCallback((splitIndex: number, error: PartGenerationError | undefined) => {
        setPartErrors((prev) => {
            if (prev[splitIndex] === error) return prev;
            const next = [...prev];
            next[splitIndex] = error;
            return next;
        });
    }, []);

    /**
     * Request audio for a part. Does nothing if the same input was already requested for it, or is what the part
     * already has. If generation fails, the part keeps its previous audio and the error is in `partErrors`.
     */
    const generateAudioForPart = React.useCallback(
        async (
            input: SynthesisInput,
            splitIndex: number,
            voice: Voice = DEFAULT_VOICE
        ): Promise<GenerateAudioResult> => {
            const previous = latestRequests.current[splitIndex];
            if (previous && previous.voice === voice && isSameInput(previous.input, input, voice)) {
                return { ok: "skipped" };
            }
            const request: PartRequest = { input, voice };
            latestRequests.current[splitIndex] = request;
            // A new request replaces the last failure: the part shows it is generating, not the old error.
            failedRequests.current[splitIndex] = undefined;
            setPartError(splitIndex, undefined);
            if (shownRequests.current[splitIndex]) setRegenerating(splitIndex, true);

            let outputAudio: Uint8Array;
            try {
                outputAudio = await generateVoice(input, voice);
            } catch (e) {
                const message = e instanceof Error ? e.message : String(e);
                // A warning, not an error: the part shows the failure to the user.
                console.warn(`Failed to generate audio for part ${splitIndex + 1}.`, e);
                if (latestRequests.current[splitIndex] !== request) {
                    return { ok: "skipped" };
                }
                // Back to what the part has, so asking for it again is a no-op and anything else is retried.
                const shown = shownRequests.current[splitIndex];
                latestRequests.current[splitIndex] = shown;
                const error: PartGenerationError = { voice, voiceInUse: shown?.voice, message };
                failedRequests.current[splitIndex] = request;
                setPartError(splitIndex, error);
                setRegenerating(splitIndex, false);
                return { ok: false, error };
            }
            if (latestRequests.current[splitIndex] !== request) {
                return { ok: "skipped" };
            }
            shownRequests.current[splitIndex] = request;
            setPartError(splitIndex, undefined);
            // Optional: stand-ins for the synthesis app in tests may leave it out.
            setPronunciationFailure(splitIndex, Boolean(pronunciationFailed?.(input)));
            setRegenerating(splitIndex, false);
            setAudioOutputs((prev) => {
                const next = [...prev];
                next[splitIndex] = outputAudio;
                return next;
            });
            return { ok: true };
        },
        [generateVoice, pronunciationFailed, setPartError, setPronunciationFailure, setRegenerating]
    );

    /** Request a part's failed audio again (its Retry action). Does nothing unless its latest request failed. */
    const retryPart = React.useCallback(
        async (splitIndex: number): Promise<GenerateAudioResult> => {
            const failed = failedRequests.current[splitIndex];
            if (!failed) return { ok: "skipped" };
            return generateAudioForPart(failed.input, splitIndex, failed.voice);
        },
        [generateAudioForPart]
    );

    /**
     * Sing a part again to fetch its words' pronunciation, after it couldn't be fetched (the note's Retry). Does nothing
     * unless the part's audio was sung without it.
     */
    const retryPronunciation = React.useCallback(
        async (splitIndex: number): Promise<GenerateAudioResult> => {
            const shown = shownRequests.current[splitIndex];
            if (!shown || !pronunciationFailures[splitIndex]) return { ok: "skipped" };
            // The same input again, so the request isn't skipped as a duplicate.
            latestRequests.current[splitIndex] = undefined;
            return generateAudioForPart(shown.input, splitIndex, shown.voice);
        },
        [generateAudioForPart, pronunciationFailures]
    );

    const resetAudioOutputs = React.useCallback(() => {
        latestRequests.current = [];
        shownRequests.current = [];
        failedRequests.current = [];
        setAudioOutputs([]);
        setPartErrors([]);
        setPronunciationFailures([]);
        setRegeneratingParts([]);
    }, []);

    return {
        audioOutputs,
        regeneratingParts,
        partErrors,
        pronunciationFailures,
        isLoadingApp,
        appLoadFailed,
        retryApp,
        isLoadingVoice,
        voiceLoadingFailed,
        failedVoices,
        retryFailedVoices,
        resetAudioOutputs,
        generateAudioForPart,
        retryPart,
        retryPronunciation,
    };
};
