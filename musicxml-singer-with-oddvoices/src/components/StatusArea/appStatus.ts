import type { Voice } from "../../oddvoices/oddvoicesUtils";

export interface AppStatusInput {
    isLoadingApp: boolean;
    /** The singer (the WebAssembly module) failed to start. */
    appLoadFailed?: boolean;
    isLoadingVoice: boolean;
    failedVoices: Voice[];
    /** The file name of the score being read, until its parts are listed. */
    readingScore?: string | null;
    /** Parts in the loaded score (0 before a score is loaded). */
    partsTotal: number;
    /** Parts whose audio is ready. */
    partsReady: number;
}

export interface AppStatus {
    /** The progress line, announced politely. */
    message: string;
    /** Whether work is under way (shows a spinner). */
    busy: boolean;
    /** An error to announce assertively, with a Retry action; undefined when all is well. */
    error?: string;
}

const listVoices = (voices: Voice[]) => {
    const quoted = voices.map((voice) => `“${voice}”`);
    return quoted.length > 1 ? `${quoted.slice(0, -1).join(", ")} and ${quoted[quoted.length - 1]}` : quoted[0];
};

const parts = (count: number) => `${count} ${count === 1 ? "part" : "parts"}`;

/** The one status the app shows: loading, voices, generation progress and voice errors. */
export const appStatus = ({
    isLoadingApp,
    appLoadFailed,
    isLoadingVoice,
    failedVoices,
    readingScore,
    partsTotal,
    partsReady,
}: AppStatusInput): AppStatus => {
    if (appLoadFailed) {
        return {
            message: "The singer didn't load",
            busy: false,
            error: "Couldn't load the singer. Check your connection and try again.",
        };
    }
    const error = failedVoices.length
        ? `Couldn't load the ${listVoices(failedVoices)} ${failedVoices.length > 1 ? "voices" : "voice"}.`
        : undefined;
    // A score can be read while the singer still loads (a ?sample= link), and its parts are what comes next.
    if (readingScore) return { message: `Reading “${readingScore}”…`, busy: true, error };
    if (isLoadingApp) return { message: "Loading the singer…", busy: true, error };
    if (partsTotal > 0 && partsReady < partsTotal) {
        return { message: `Generating audio · ${partsReady} of ${parts(partsTotal)} ready`, busy: true, error };
    }
    if (partsTotal > 0) return { message: `${parts(partsTotal)} ready`, busy: false, error };
    if (isLoadingVoice) return { message: "Loading the voice…", busy: true, error };
    return { message: "Ready to sing", busy: false, error };
};
