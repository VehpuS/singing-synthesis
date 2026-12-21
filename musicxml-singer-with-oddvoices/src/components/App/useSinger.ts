import React from "react";
import { filter, forEach } from "lodash";

import { Voice } from "../../oddvoices/oddvoicesUtils";
import { appStatus } from "../StatusArea/appStatus";
import { useGenerateAudio } from "./useGenerateAudio";
import { readScore, withLyricsLanguage, type ScoreParts } from "./readScore";

/** What loading a score came to: loaded, or the message the page shows instead. */
export type LoadOutcome = { loaded: true } | { loaded: false; error: string };

/**
 * The app's state: the uploaded score, its parts and their voices, generation (in a web worker) and the one status
 * the app shows. `App` only arranges what this returns.
 */
export const useSinger = () => {
    const [rawFile, setRawFile] = React.useState<string>("");
    const [oddVoiceOutputs, setOddVoiceOutputs] = React.useState<ScoreParts>([]);
    const [, startTransition] = React.useTransition();

    const {
        audioOutputs,
        regeneratingParts,
        partErrors,
        isLoadingApp,
        appLoadFailed,
        retryApp,
        isLoadingVoice,
        failedVoices,
        retryFailedVoices,
        resetAudioOutputs,
        generateAudioForPart,
        retryPart,
    } = useGenerateAudio();

    const [uploadError, setUploadError] = React.useState<string | null>(null);

    const [customVoicePerPart, setCustomVoicePerPart] = React.useState<Array<Voice | undefined>>([]);

    // The language Sinsy sings the score's lyrics in (sinsy-languages 5.2): guessed when the score is read, until chosen.
    const [scoreLanguage, setScoreLanguageState] = React.useState<{ language: string; guessed: boolean }>();

    // Goes up with each new score, so playback stops and releases the previous score's parts.
    const [scoreVersion, setScoreVersion] = React.useState(0);
    const resetForNewScore = React.useCallback(() => {
        resetAudioOutputs();
        setScoreVersion((version) => version + 1);
    }, [resetAudioOutputs]);

    /**
     * Load a score from its text: the upload button, a dropped file and the samples all come here. A file that can't
     * be used keeps the current score and sets `uploadError`. Returns whether the score was loaded, and the error if not.
     * With `voice`, every part starts on that voice (a language demo starts on Sinsy); otherwise each part keeps the voice it had.
     */
    const loadScore = React.useCallback(
        (fileName: string, text: string, { voice }: { voice?: Voice } = {}): LoadOutcome => {
            const result = readScore(fileName, text);
            if ("error" in result) {
                setUploadError(result.error);
                return { loaded: false, error: result.error };
            }
            setUploadError(null);
            // Clear first so the previous score's parts unmount, then show the new score.
            resetForNewScore();
            setOddVoiceOutputs([]);
            setRawFile("");
            if (voice) setCustomVoicePerPart(result.parts.map(() => voice));
            startTransition(() => {
                setOddVoiceOutputs(result.parts);
                setRawFile(text);
                setScoreLanguageState({ language: result.lyricsLanguage, guessed: true });
            });
            return { loaded: true };
        },
        [resetForNewScore]
    );
    const loadFile = React.useCallback(async (file: File) => loadScore(file.name, await file.text()), [loadScore]);

    // Goes up with each Retry, so the generation effect asks again for parts whose voice failed.
    const [retryCount, setRetryCount] = React.useState(0);
    const retry = React.useCallback(() => {
        if (appLoadFailed) {
            retryApp();
            return;
        }
        retryFailedVoices();
        setRetryCount((count) => count + 1);
    }, [appLoadFailed, retryApp, retryFailedVoices]);

    /** Sings the score in another language: every part without a language of its own is sung again by Sinsy. */
    const setScoreLanguage = React.useCallback((language: string) => {
        setScoreLanguageState({ language, guessed: false });
        setOddVoiceOutputs((parts) =>
            parts.map((part) => (part.lyricsLanguageOverride ? part : withLyricsLanguage(part, language)))
        );
    }, []);

    /** Gives a part a language of its own, or with `undefined` the score's language again. */
    const setPartLanguage = React.useCallback(
        (splitIndex: number, language: string | undefined) => {
            if (!scoreLanguage) return;
            setOddVoiceOutputs((parts) =>
                parts.map((part, i) =>
                    i === splitIndex ? withLyricsLanguage(part, language ?? scoreLanguage.language, language) : part
                )
            );
        },
        [scoreLanguage]
    );

    // Synthesis runs in a web worker; generateAudioForPart skips parts whose input hasn't changed.
    React.useEffect(() => {
        forEach(oddVoiceOutputs, (oddVoiceOutput, i) => {
            const oddVoiceJson = oddVoiceOutput?.output;
            if (oddVoiceJson) {
                const voice = customVoicePerPart?.[i] ?? Voice.air;
                void generateAudioForPart({ oddVoiceJson, uscore: oddVoiceOutput.uscore }, i, voice).then((result) => {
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
        appLoadFailed,
        isLoadingVoice,
        failedVoices,
        partsTotal: oddVoiceOutputs.length,
        partsReady: filter(oddVoiceOutputs, (_, i) => !!audioOutputs[i]).length,
    });

    return {
        rawFile,
        loadScore,
        loadFile,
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
        /** A failed part's Retry: requests its audio again. */
        retryPart,
        customVoicePerPart,
        setCustomVoicePerPart,
        /** The score's lyrics language for Sinsy, and whether it is the app's guess. */
        scoreLanguage,
        setScoreLanguage,
        setPartLanguage,
        status,
    };
};
