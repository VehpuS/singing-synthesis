// The app's WebMCP tools (openspec/changes/agent-access, tasks 3.1 to 3.5, design Decisions 5 to 7). Each tool calls
// what the page's controls call and resolves once the page shows the result. Renders nothing; registers nothing in a
// browser without `document.modelContext`.

import { useWebMCP } from "use-webmcp-tool";

import type { LoadOutcome } from "../components/App/useSinger";
import { Voice, voiceEngine } from "../oddvoices/oddvoicesUtils";
import { pronunciationKey } from "../oddvoices/pronouncedLyrics";
import { usePlayback } from "../playback/usePlayback";
import { SAMPLES_BY_ID, type SampleScore } from "../samples";
import { openScore, type OpenedScore } from "../scoreFiles";
import {
    type ScorePart,
    type ScoreParts,
    type ScoreVerses,
    hasEditedLyrics,
    partRef,
    withEditedLyrics,
} from "../components/App/readScore";
import { partFileName } from "../components/Part/partFileName";
import type { LyricsLanguages, Target } from "../lyricsLanguages";
import { barStartSeconds } from "./bars";
import { TOOLS } from "./definitions";
import { languageOfPart, scoreShape, wantedLanguage, withLanguage } from "./languages";
import { type LyricsEdit, editedLyrics, partLyrics } from "./lyrics";
import { partNames, resolveLanguage, resolvePart } from "./resolve";
import { scoreSummary, toolPartStatus, type ScoreState } from "./scoreSummary";
import { useCommittedState } from "./useCommittedState";

/** The most MusicXML text `load_musicxml` takes: more is unusual for a tool argument (design Decision 6). */
export const MAX_MUSICXML_BYTES = 5 * 1024 * 1024;
/** How long a tool waits for parts to be sung before answering with them still generating. */
export const SINGING_WAIT_MS = 90_000;
const APP_LOADING_WAIT_MS = 30_000;
const COMMIT_WAIT_MS = 5_000;

type SingerState = Omit<ScoreState, "playback"> & {
    rawFile: string;
    uploadError: string | null;
    scoreVersion: number;
    /** How the score's verses can be sung, where it has several. */
    scoreVerses?: ScoreVerses;
    isLoadingApp: boolean;
};

export interface AgentToolsProps {
    singer: SingerState & {
        loadScore: (fileName: string, score: string | Promise<OpenedScore>) => Promise<LoadOutcome>;
        setCustomVoicePerPart: React.Dispatch<React.SetStateAction<Array<Voice | undefined>>>;
        setLyricsLanguages: (languages: LyricsLanguages) => void;
        setOddVoiceOutputs: React.Dispatch<React.SetStateAction<ScoreParts>>;
    };
    loadSample: (sample: SampleScore) => Promise<LoadOutcome>;
    /** How long after Play to check that the browser is really playing. */
    playCheckMs?: number;
}

interface PartChange {
    part: string;
    voice?: Voice;
    lyrics_language?: string;
    muted?: boolean;
    solo?: boolean;
    volume?: number;
}

const sleep = (ms: number, signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, ms);
        signal.addEventListener("abort", () => {
            clearTimeout(timer);
            reject(signal.reason);
        });
    });

export function AgentTools({ singer, loadSample, playCheckMs = 800 }: AgentToolsProps) {
    // Re-renders on every playback change, so waits see the committed mix.
    const { engine, mix } = usePlayback();
    const { latest, waitFor } = useCommittedState<SingerState & { mix: typeof mix }>({
        oddVoiceOutputs: singer.oddVoiceOutputs,
        audioOutputs: singer.audioOutputs,
        regeneratingParts: singer.regeneratingParts,
        partErrors: singer.partErrors,
        customVoicePerPart: singer.customVoicePerPart,
        lyricsLanguages: singer.lyricsLanguages,
        bars: singer.bars,
        scoreVerses: singer.scoreVerses,
        importNote: singer.importNote,
        rawFile: singer.rawFile,
        uploadError: singer.uploadError,
        scoreVersion: singer.scoreVersion,
        isLoadingApp: singer.isLoadingApp,
        mix,
    });

    /** The summary of what the page shows now, with the playback position read at this moment. */
    const summary = () => {
        const snapshot = engine.getSnapshot();
        return scoreSummary({
            ...latest.current,
            playback: { ...snapshot, position: engine.getPosition() },
        });
    };
    const allSung = (state: SingerState) =>
        state.oddVoiceOutputs.every((_, i) => toolPartStatus({ ...state, playback: NO_PLAYBACK }, i) !== "generating");

    /** Refuses to replace a score the user worked on, unless the agent says the user agreed. */
    const keepEdits = (discardEdits: boolean | undefined) => {
        const { oddVoiceOutputs, lyricsLanguages } = latest.current;
        const edited = oddVoiceOutputs.some(hasEditedLyrics) || Boolean(lyricsLanguages?.changes.length);
        if (edited && discardEdits !== true) {
            throw new Error(
                "The user edited the open score's lyrics or their languages, and loading another score loses that. " +
                    "Ask the user first; if they agree, call again with discard_edits set to true."
            );
        }
    };

    /**
     * Makes a change, waits until the page has it, and then until every part that sings something else now is sung again.
     */
    const changeAndSing = async (
        change: () => void,
        isCommitted: (state: SingerState & { mix: typeof mix }) => boolean,
        signal: AbortSignal
    ) => {
        const { oddVoiceOutputs, customVoicePerPart, audioOutputs, partErrors } = latest.current;
        const before = oddVoiceOutputs.map((part, i) => ({
            i,
            sung: whatIsSung(part, customVoicePerPart[i]),
            audio: audioOutputs[i],
            error: partErrors[i],
        }));
        change();
        await waitFor(isCommitted, { signal, timeoutMs: COMMIT_WAIT_MS });
        const committed = latest.current;
        const again = before.filter(
            ({ i, sung }) => whatIsSung(committed.oddVoiceOutputs[i], committed.customVoicePerPart[i]) !== sung
        );
        await waitFor(
            (state) =>
                again.every(
                    ({ i, audio, error }) =>
                        state.audioOutputs[i] !== audio || (!!state.partErrors[i] && state.partErrors[i] !== error)
                ),
            { signal, timeoutMs: SINGING_WAIT_MS }
        );
    };
    /** Has some of the score sung in a language, or as the rest of it without one, and answers once it is. */
    const chooseLanguage = async (target: Target, language: string | undefined, signal: AbortSignal) => {
        const state = latest.current;
        const next = withLanguage(languagesNow(state), target, language, scoreShape(state.oddVoiceOutputs, state.scoreVerses));
        await changeAndSing(
            () => singer.setLyricsLanguages(next),
            ({ lyricsLanguages }) => lyricsLanguages === next,
            signal
        );
        return summary();
    };
    const languagesNow = (state: SingerState): LyricsLanguages => {
        if (!state.lyricsLanguages) throw new Error("No score is open.");
        return state.lyricsLanguages;
    };

    /** Loads through `load`, then waits for the page to list the new score's parts, and for them to be sung. */
    const loadAndWait = async (load: () => LoadOutcome | Promise<LoadOutcome>, signal: AbortSignal) => {
        const ready = await waitFor((state) => !state.isLoadingApp, {
            signal,
            timeoutMs: APP_LOADING_WAIT_MS,
        });
        if (ready.timedOut) throw new Error("The app is still loading its voices. Try again in a moment.");
        const version = latest.current.scoreVersion;
        const outcome = await load();
        if (!outcome.loaded) {
            // The page shows the error before the agent hears it.
            await waitFor((state) => state.uploadError === outcome.error, { signal, timeoutMs: COMMIT_WAIT_MS });
            throw new Error(outcome.error);
        }
        await waitFor((state) => state.scoreVersion > version && state.oddVoiceOutputs.length > 0 && !!state.rawFile, {
            signal,
            timeoutMs: COMMIT_WAIT_MS,
        });
        await waitFor(allSung, { signal, timeoutMs: SINGING_WAIT_MS });
        return summary();
    };

    const hasScore = singer.oddVoiceOutputs.length > 0;
    const anyPartReady = singer.oddVoiceOutputs.some((_, i) => !!singer.audioOutputs[i]);

    useWebMCP<{ sample: string; discard_edits?: boolean }>({
        ...TOOLS.load_sample,
        pending: singer.isLoadingApp,
        execute: async ({ sample, discard_edits }, { signal }) => {
            const score = SAMPLES_BY_ID.get(sample);
            if (!score)
                throw new Error(
                    `There is no sample "${sample}". Pick one of: ${[...SAMPLES_BY_ID.keys()].join(", ")}.`
                );
            keepEdits(discard_edits);
            return loadAndWait(() => loadSample(score), signal);
        },
    });

    useWebMCP<{ file_name: string; musicxml: string; discard_edits?: boolean }>({
        ...TOOLS.load_musicxml,
        pending: singer.isLoadingApp,
        execute: async ({ file_name, musicxml, discard_edits }, { signal }) => {
            if (typeof musicxml !== "string" || !musicxml.trim()) throw new Error("The MusicXML text is empty.");
            if (new Blob([musicxml]).size > MAX_MUSICXML_BYTES) {
                throw new Error("The score is over 5 MB. Ask the user to upload it in the page instead.");
            }
            keepEdits(discard_edits);
            const name = String(file_name || "score.musicxml");
            return loadAndWait(() => singer.loadScore(name, musicxml), signal);
        },
    });

    useWebMCP<{ url: string; discard_edits?: boolean }>({
        ...TOOLS.load_score_from_url,
        pending: singer.isLoadingApp,
        execute: async ({ url, discard_edits }, { signal }) => {
            let address: URL;
            try {
                address = new URL(String(url));
            } catch {
                throw new Error("Give the score's full web address, starting with https://.");
            }
            if (address.protocol !== "https:") throw new Error("The address has to start with https://.");
            keepEdits(discard_edits);
            let response: Response;
            try {
                response = await fetch(address.toString(), { signal, credentials: "omit" });
            } catch (error) {
                if (signal.aborted) throw error;
                throw new Error(
                    "That site doesn't let other pages read its files, or it can't be reached. " +
                        "Ask the user to download the score and upload it in the page."
                );
            }
            if (!response.ok) throw new Error(`The site answered ${response.status} for that address.`);
            if (Number(response.headers.get("content-length")) > MAX_MUSICXML_BYTES) {
                throw new Error("The score is over 5 MB. Ask the user to upload it in the page instead.");
            }
            const bytes = new Uint8Array(await response.arrayBuffer());
            if (bytes.byteLength > MAX_MUSICXML_BYTES) {
                throw new Error("The score is over 5 MB. Ask the user to upload it in the page instead.");
            }
            const last = address.pathname.split("/").pop() || "";
            let name = last;
            try {
                name = decodeURIComponent(last);
            } catch {
                // A malformed escape: keep the name as it's written.
            }
            name ||= "score.musicxml";
            // An .mxl, a MuseScore score or a song from a singing editor is opened as an upload opens it, with the
            // upload's messages (open-compressed-mxl, Decision 5; import-utau-projects and open-musescore-files,
            // Decision 6).
            return loadAndWait(() => singer.loadScore(name, openScore(bytes, name)), signal);
        },
    });

    useWebMCP({
        ...TOOLS.get_score,
        enabled: hasScore,
        execute: () => summary(),
    });

    useWebMCP<{ parts: PartChange[] }>({
        ...TOOLS.update_parts,
        enabled: hasScore,
        execute: async ({ parts: changes }, { signal }) => {
            if (!Array.isArray(changes) || changes.length === 0) throw new Error("Name at least one part to change.");
            const state = latest.current;
            // Every entry is checked before anything changes.
            const planned = changes.map((change) => {
                const index = resolvePart(state.oddVoiceOutputs, change.part);
                const current = state.customVoicePerPart[index] ?? Voice.air;
                if (change.voice !== undefined && !Object.values(Voice).includes(change.voice)) {
                    throw new Error(`"${change.voice}" isn't a voice. Use one of: ${Object.values(Voice).join(", ")}.`);
                }
                const voice = change.voice ?? current;
                let language: { wanted: string | undefined } | undefined;
                if (change.lyrics_language !== undefined) {
                    // Sinsy sings in it; oddvoices pronounces the part's words in it (oddvoices-other-scripts).
                    const wanted = wantedLanguage(change.lyrics_language);
                    const ref = partRef(state.oddVoiceOutputs[index].splitParams);
                    if (wanted !== languageOfPart(languagesNow(state), ref)) language = { wanted };
                }
                if (change.volume !== undefined && !(change.volume >= 0 && change.volume <= 1)) {
                    throw new Error("Volume goes from 0 (silent) to 1 (full).");
                }
                return {
                    index,
                    change,
                    voice: voice !== current ? voice : undefined,
                    language,
                };
            });
            const indexes = planned.map(({ index }) => index);
            const twice = indexes.find((index, i) => indexes.indexOf(index) !== i);
            if (twice !== undefined) throw new Error("Name each part once; put all of a part's changes in one entry.");

            const voices = planned.filter((plan) => plan.voice);
            const shape = scoreShape(state.oddVoiceOutputs, state.scoreVerses);
            let languages = languagesNow(state);
            for (const { index, language } of planned) {
                if (!language) continue;
                const parts = [shape.parts[index]];
                languages = withLanguage(languages, { place: { kind: "part" }, parts }, language.wanted, shape);
            }
            await changeAndSing(
                () => {
                    if (voices.length > 0) {
                        singer.setCustomVoicePerPart((previous) => {
                            const next = [...previous];
                            for (const { index, voice } of voices) next[index] = voice;
                            return next;
                        });
                    }
                    if (languages !== state.lyricsLanguages) singer.setLyricsLanguages(languages);
                    for (const { index, change } of planned) {
                        const mixChange = {
                            ...(change.muted !== undefined ? { muted: !!change.muted } : {}),
                            ...(change.solo !== undefined ? { soloed: !!change.solo } : {}),
                            ...(change.volume !== undefined ? { volume: change.volume } : {}),
                        };
                        if (Object.keys(mixChange).length > 0) engine.setPartMix(index, mixChange);
                    }
                },
                (committed) =>
                    committed.mix === engine.getSnapshot().mix &&
                    committed.lyricsLanguages === languages &&
                    voices.every(
                        // A voice that failed at once is already back to the one before.
                        ({ index, voice }) => committed.customVoicePerPart[index] === voice || !!committed.partErrors[index]
                    ),
                signal
            );
            return summary();
        },
    });

    useWebMCP<{ language: string }>({
        ...TOOLS.set_score_language,
        enabled: hasScore,
        execute: async ({ language }, { signal }) => {
            const state = latest.current;
            const languages = languagesNow(state);
            const code = resolveLanguage(language);
            if (languages.song.language === code) return summary();
            return chooseLanguage({ place: { kind: "part" } }, code, signal);
        },
    });

    useWebMCP<{ from_bar: number; to_bar?: number; language: string; parts?: string[] }>({
        ...TOOLS.set_bars_language,
        enabled: hasScore,
        execute: async ({ from_bar, to_bar = from_bar, language, parts }, { signal }) => {
            const { oddVoiceOutputs, bars = [] } = latest.current;
            const [from, to] = [from_bar, to_bar].map((number) => bars.indexOf(String(number)));
            if (from < 0 || to < from) {
                throw new Error(
                    `The score has no bars ${from_bar} to ${to_bar}. ` +
                        `Its bars are numbered ${bars[0]} to ${bars[bars.length - 1]}.`
                );
            }
            const wanted = wantedLanguage(language);
            const refs = parts?.map((part) => partRef(oddVoiceOutputs[resolvePart(oddVoiceOutputs, part)].splitParams));
            const target: Target = { place: { kind: "bars", from, to }, ...(refs?.length ? { parts: refs } : {}) };
            return chooseLanguage(target, wanted, signal);
        },
    });

    /** A part's lyrics as get_lyrics and edit_lyrics report them. */
    const lyricsOf = (index: number) => {
        const state = latest.current;
        return partLyrics(
            state.oddVoiceOutputs[index],
            partNames(state.oddVoiceOutputs)[index],
            state.customVoicePerPart[index] ?? Voice.air,
            toolPartStatus({ ...state, playback: NO_PLAYBACK }, index)
        );
    };

    useWebMCP<{ part: string }>({
        ...TOOLS.get_lyrics,
        enabled: hasScore,
        execute: ({ part }) => lyricsOf(resolvePart(latest.current.oddVoiceOutputs, part)),
    });

    useWebMCP<{ part: string } & LyricsEdit>({
        ...TOOLS.edit_lyrics,
        enabled: hasScore,
        execute: async ({ part, ...edit }, { signal }) => {
            const state = latest.current;
            const index = resolvePart(state.oddVoiceOutputs, part);
            const edited = editedLyrics(
                state.oddVoiceOutputs[index],
                partNames(state.oddVoiceOutputs)[index],
                state.customVoicePerPart[index] ?? Voice.air,
                edit,
                scoreShape(state.oddVoiceOutputs, state.scoreVerses)
            );
            if (!edited) return lyricsOf(index);
            const { lyrics, languages } = edited;
            const next = withEditedLyrics(state.oddVoiceOutputs[index], lyrics);
            await changeAndSing(
                () => {
                    // As the dialog saves: the part is replaced with its edited version, and sung again.
                    singer.setOddVoiceOutputs((previous) => previous.map((p, i) => (i === index ? next : p)));
                    if (languages !== state.lyricsLanguages) singer.setLyricsLanguages(languages);
                },
                (committed) =>
                    committed.lyricsLanguages === languages &&
                    committed.oddVoiceOutputs[index]?.output.lyrics === next.output.lyrics,
                signal
            );
            return lyricsOf(index);
        },
    });

    useWebMCP<{ action: "play" | "pause" | "stop" | "seek"; seconds?: number; bar?: number }>({
        ...TOOLS.control_playback,
        enabled: hasScore,
        execute: async ({ action, seconds, bar }, { signal }) => {
            switch (action) {
                case "play": {
                    if (engine.partIds().length === 0) {
                        throw new Error("No part is ready to play yet. Wait until get_score shows a part ready.");
                    }
                    engine.play();
                    const start = engine.getPosition();
                    await sleep(playCheckMs, signal);
                    const snapshot = engine.getSnapshot();
                    // A browser that won't start audio without a tap either refuses (blocked) or never starts the clock.
                    const stalled =
                        snapshot.state === "playing" && engine.getPosition() === start && start < snapshot.duration;
                    if (snapshot.state === "blocked" || stalled) {
                        engine.pause();
                        throw new Error(
                            "The browser won't play sound until the user presses Play in the page once. Ask them to."
                        );
                    }
                    break;
                }
                case "pause":
                    engine.pause();
                    break;
                case "stop":
                    engine.stop();
                    break;
                case "seek":
                    if (bar !== undefined) {
                        if (seconds !== undefined) throw new Error("Give seconds or bar, not both.");
                        const state = latest.current;
                        engine.seek(barStartSeconds(state.rawFile, state.oddVoiceOutputs, bar));
                        break;
                    }
                    if (typeof seconds !== "number" || !(seconds >= 0)) {
                        throw new Error(
                            "Give seconds (the time in the score to move to, from 0) or bar (a bar number in the score)."
                        );
                    }
                    engine.seek(seconds);
                    break;
                default:
                    throw new Error('The action is one of "play", "pause", "stop" or "seek".');
            }
            const { playback } = summary();
            return playback;
        },
    });

    useWebMCP<{ part: string; format: "wav" | "json" }>({
        ...TOOLS.download_part,
        enabled: anyPartReady,
        execute: ({ part, format }) => {
            const state = latest.current;
            const index = resolvePart(state.oddVoiceOutputs, part);
            const audio = state.audioOutputs[index];
            if (!audio) throw new Error(`${part} isn't sung yet. Wait until get_score shows it ready.`);
            if (format !== "wav" && format !== "json") throw new Error('The format is "wav" or "json".');
            const { output, splitParams } = state.oddVoiceOutputs[index];
            const fileName = partFileName(splitParams, format);
            const blob =
                format === "wav"
                    ? new Blob([audio], { type: "audio/wav" })
                    : new Blob([JSON.stringify(output, null, 2)], {
                          type: "application/json",
                      });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = fileName;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
            return { file_name: fileName };
        },
    });

    return null;
}

/** What a part's audio depends on, for telling whether a change has it sung again. */
const whatIsSung = (part: ScorePart | undefined, voice: Voice = Voice.air): string =>
    !part
        ? ""
        : voiceEngine(voice) === "sinsy"
          ? `${voice} ${part.uscore}`
          : // Where its words stay English, a language makes no difference to oddvoices.
            `${voice} ${part.output.lyrics} ${pronunciationKey(part.uscore)}`;

const NO_PLAYBACK: ScoreState["playback"] = {
    state: "stopped",
    position: 0,
    duration: 0,
    mix: new Map(),
};
