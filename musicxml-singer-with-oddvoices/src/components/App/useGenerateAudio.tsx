import React from "react";
import { isEqual } from "lodash";

import { DEFAULT_VOICE, useOddVoicesApp } from "../../oddvoices";
import { OddVoiceJSON } from "../../oddVoiceJSON/oddVoiceHelpers";
import { Voice } from "../../oddvoices/oddvoicesUtils";

interface PartRequest {
    oddVoiceJson: OddVoiceJSON;
    voice: Voice;
}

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
    const { isLoadingApp, isLoadingVoice, voiceLoadingFailed, generateVoiceFromOddVoiceJson } = useOddVoicesApp();

    const [audioOutputs, setAudioOutputs] = React.useState<Uint8Array[]>([]);
    // The latest input requested for each part. Used to skip duplicate requests and to drop
    // results that were superseded (e.g. lyrics edited or voice changed) while being generated.
    const latestRequests = React.useRef<Array<PartRequest | undefined>>([]);
    // The request whose audio each part currently has.
    const shownRequests = React.useRef<Array<PartRequest | undefined>>([]);
    const [partErrors, setPartErrors] = React.useState<Array<PartGenerationError | undefined>>([]);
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
            oddVoiceJson: OddVoiceJSON,
            splitIndex: number,
            voice: Voice = DEFAULT_VOICE
        ): Promise<GenerateAudioResult> => {
            const previous = latestRequests.current[splitIndex];
            if (previous && previous.voice === voice && isEqual(previous.oddVoiceJson, oddVoiceJson)) {
                return { ok: "skipped" };
            }
            const request: PartRequest = { oddVoiceJson, voice };
            latestRequests.current[splitIndex] = request;

            let outputAudio: Uint8Array;
            try {
                outputAudio = await generateVoiceFromOddVoiceJson(oddVoiceJson, voice);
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
                setPartError(splitIndex, error);
                return { ok: false, error };
            }
            if (latestRequests.current[splitIndex] !== request) {
                return { ok: "skipped" };
            }
            shownRequests.current[splitIndex] = request;
            setPartError(splitIndex, undefined);
            setAudioOutputs((prev) => {
                const next = [...prev];
                next[splitIndex] = outputAudio;
                return next;
            });
            return { ok: true };
        },
        [generateVoiceFromOddVoiceJson, setPartError]
    );

    const resetAudioOutputs = React.useCallback(() => {
        latestRequests.current = [];
        shownRequests.current = [];
        setAudioOutputs([]);
        setPartErrors([]);
    }, []);

    return {
        audioOutputs,
        partErrors,
        isLoadingApp,
        isLoadingVoice,
        voiceLoadingFailed,
        resetAudioOutputs,
        generateAudioForPart,
    };
};
