import React from "react";
import { isEqual } from "lodash";

import { DEFAULT_VOICE, useOddVoicesApp } from "../../oddvoices";
import { OddVoiceJSON } from "../../oddVoiceJSON/oddVoiceHelpers";
import { Voice } from "../../oddvoices/oddvoicesUtils";

interface PartRequest {
    oddVoiceJson: OddVoiceJSON;
    voice: Voice;
}

export const useGenerateAudio = () => {
    const { isLoadingApp, isLoadingVoice, voiceLoadingFailed, generateVoiceFromOddVoiceJson } = useOddVoicesApp();

    const [audioOutputs, setAudioOutputs] = React.useState<Uint8Array[]>([]);
    // The latest input requested for each part. Used to skip duplicate requests and to drop
    // results that were superseded (e.g. lyrics edited or voice changed) while being generated.
    const latestRequests = React.useRef<Array<PartRequest | undefined>>([]);

    /** Request audio for a part. Does nothing if the same input was already requested for it. */
    const generateAudioForPart = React.useCallback(
        async (oddVoiceJson: OddVoiceJSON, splitIndex: number, voice: Voice = DEFAULT_VOICE) => {
            const previous = latestRequests.current[splitIndex];
            if (previous && previous.voice === voice && isEqual(previous.oddVoiceJson, oddVoiceJson)) {
                return;
            }
            const request: PartRequest = { oddVoiceJson, voice };
            latestRequests.current[splitIndex] = request;

            let outputAudio: Uint8Array;
            try {
                outputAudio = await generateVoiceFromOddVoiceJson(oddVoiceJson, voice);
            } catch (e) {
                console.error(`Failed to generate audio for part ${splitIndex + 1}.`, e);
                if (latestRequests.current[splitIndex] === request) {
                    // Allow the same input to be retried.
                    latestRequests.current[splitIndex] = undefined;
                }
                return;
            }
            if (latestRequests.current[splitIndex] !== request) {
                return;
            }
            setAudioOutputs((prev) => {
                const next = [...prev];
                next[splitIndex] = outputAudio;
                return next;
            });
        },
        [generateVoiceFromOddVoiceJson]
    );

    const resetAudioOutputs = React.useCallback(() => {
        latestRequests.current = [];
        setAudioOutputs([]);
    }, []);

    return {
        audioOutputs,
        isLoadingApp,
        isLoadingVoice,
        voiceLoadingFailed,
        resetAudioOutputs,
        generateAudioForPart,
    };
};
