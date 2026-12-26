// What get_score returns, and what the tools that load or change the score return after their change
// (openspec/changes/agent-access, design Decision 6). Its shape is `SCORE_OUTPUT_SCHEMA` in definitions.ts.

import type { ScoreParts } from "../components/App/readScore";
import type { PartGenerationError } from "../components/App/useGenerateAudio";
import { generationErrorText } from "../components/Part/generationErrorText";
import { partStatus } from "../components/Part/partStatus";
import { Voice } from "../oddvoices/oddvoicesUtils";
import type { PlaybackState } from "../playback/engine";
import { DEFAULT_PART_MIX, type PartMix } from "../playback/mix";
import { languageName, partNames } from "./resolve";

/** The app state the tools read: a subset of `useSinger()` and the playback engine's snapshot. */
export interface ScoreState {
    oddVoiceOutputs: ScoreParts;
    audioOutputs: ReadonlyArray<Uint8Array | undefined>;
    regeneratingParts: ReadonlyArray<boolean | undefined>;
    partErrors: ReadonlyArray<PartGenerationError | undefined>;
    customVoicePerPart: ReadonlyArray<Voice | undefined>;
    scoreLanguage?: { language: string; guessed: boolean };
    importNote?: string;
    playback: {
        state: PlaybackState;
        position: number;
        duration: number;
        mix: ReadonlyMap<number, PartMix>;
    };
}

export type ToolPartStatus = "generating" | "ready" | "failed";

export interface ScoreSummary {
    lyrics_language?: { code: string; name: string; guessed: boolean };
    /** For a song from a singing editor: the sentence the page shows on what the app left out of it. */
    import_note?: string;
    parts: Array<{
        part: string;
        voice: Voice;
        lyrics_language?: string;
        status: ToolPartStatus;
        error?: string;
        /** The mix, only where it differs from the default, to keep the summary short for scores with many parts. */
        muted?: true;
        solo?: true;
        volume?: number;
    }>;
    playback: {
        state: PlaybackState;
        position_seconds: number;
        duration_seconds: number;
    };
}

/** A part as its card shows it: generating (first audio or again), failed with no audio, or ready. */
export const toolPartStatus = (state: ScoreState, i: number): ToolPartStatus => {
    const { state: shown } = partStatus({
        hasAudio: !!state.audioOutputs[i],
        regenerating: !!state.regeneratingParts[i],
        failed: !!state.partErrors[i],
    });
    return shown === "regenerating" ? "generating" : shown;
};

const seconds = (value: number) => Math.round(value * 10) / 10;

export const scoreSummary = (state: ScoreState): ScoreSummary => {
    const names = partNames(state.oddVoiceOutputs);
    return {
        ...(state.scoreLanguage
            ? {
                  lyrics_language: {
                      code: state.scoreLanguage.language,
                      name: languageName(state.scoreLanguage.language),
                      guessed: state.scoreLanguage.guessed,
                  },
              }
            : {}),
        ...(state.importNote ? { import_note: state.importNote } : {}),
        parts: state.oddVoiceOutputs.map((part, i) => {
            const mix = state.playback.mix.get(i) ?? DEFAULT_PART_MIX;
            const error = state.partErrors[i];
            return {
                part: names[i],
                voice: state.customVoicePerPart[i] ?? Voice.air,
                ...(part.lyricsLanguageOverride ? { lyrics_language: part.lyricsLanguageOverride } : {}),
                status: toolPartStatus(state, i),
                ...(error ? { error: generationErrorText(error) } : {}),
                ...(mix.muted ? { muted: true as const } : {}),
                ...(mix.soloed ? { solo: true as const } : {}),
                ...(mix.volume < 1 ? { volume: mix.volume } : {}),
            };
        }),
        playback: {
            state: state.playback.state,
            position_seconds: seconds(state.playback.position),
            duration_seconds: seconds(state.playback.duration),
        },
    };
};
