import React from "react";
import { filter, forEach } from "lodash";

import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { Voice } from "../../oddvoices/oddvoicesUtils";
import { appStatus } from "../StatusArea/appStatus";
import { useGenerateAudio } from "./useGenerateAudio";

/**
 * The app's state: the uploaded score, its parts and their voices, generation (in a web worker) and the one status
 * the app shows. `App` only arranges what this returns.
 */
export const useSinger = () => {
    const [rawFile, setRawFile] = React.useState<string>("");
    const [oddVoiceOutputs, setOddVoiceOutputs] = React.useState<
        ReturnType<typeof createSplitOddVoiceJsonInputsFromMusicXml>
    >([]);

    const {
        audioOutputs,
        regeneratingParts,
        partErrors,
        isLoadingApp,
        isLoadingVoice,
        failedVoices,
        retryFailedVoices,
        resetAudioOutputs,
        generateAudioForPart,
    } = useGenerateAudio();

    const [uploadError, setUploadError] = React.useState<string | null>(null);

    // Goes up with each new score, so playback stops and releases the previous score's parts.
    const [scoreVersion, setScoreVersion] = React.useState(0);
    const resetForNewScore = React.useCallback(() => {
        resetAudioOutputs();
        setScoreVersion((version) => version + 1);
    }, [resetAudioOutputs]);

    // Goes up with each Retry, so the generation effect asks again for parts whose voice failed.
    const [retryCount, setRetryCount] = React.useState(0);
    const retry = React.useCallback(() => {
        retryFailedVoices();
        setRetryCount((count) => count + 1);
    }, [retryFailedVoices]);

    const [customVoicePerPart, setCustomVoicePerPart] = React.useState<Array<Voice | undefined>>([]);

    // Synthesis runs in a web worker; generateAudioForPart skips parts whose input hasn't changed.
    React.useEffect(() => {
        forEach(oddVoiceOutputs, (oddVoiceOutput, i) => {
            const oddVoiceJson = oddVoiceOutput?.output;
            if (oddVoiceJson) {
                const voice = customVoicePerPart?.[i] ?? Voice.air;
                void generateAudioForPart(oddVoiceJson, i, voice).then((result) => {
                    // The voice failed: show the voice the part's audio still uses, not the one that failed.
                    const voiceInUse = result.ok === false ? result.error.voiceInUse : undefined;
                    if (voiceInUse && voiceInUse !== voice) {
                        setCustomVoicePerPart((prev) => {
                            if ((prev[i] ?? Voice.air) !== voice) return prev;
                            const next = [...prev];
                            next[i] = voiceInUse;
                            return next;
                        });
                    }
                });
            }
        });
    }, [generateAudioForPart, customVoicePerPart, oddVoiceOutputs, retryCount]);

    const status = appStatus({
        isLoadingApp,
        isLoadingVoice,
        failedVoices,
        partsTotal: oddVoiceOutputs.length,
        partsReady: filter(oddVoiceOutputs, (_, i) => !!audioOutputs[i]).length,
    });

    return {
        rawFile,
        setRawFile,
        oddVoiceOutputs,
        setOddVoiceOutputs,
        audioOutputs,
        regeneratingParts,
        partErrors,
        isLoadingApp,
        uploadError,
        setUploadError,
        scoreVersion,
        resetForNewScore,
        retry,
        customVoicePerPart,
        setCustomVoicePerPart,
        status,
    };
};
