// The app's WebMCP tools (openspec/changes/agent-access, tasks 3.1 to 3.5, design Decisions 5 to 7). Each tool calls
// what the page's controls call and resolves once the page shows the result. Renders nothing; registers nothing in a
// browser without `document.modelContext`.

import { useWebMCP } from "use-webmcp-tool";

import type { LoadOutcome } from "../components/App/useSinger";
import { partFileName } from "../components/Part/partFileName";
import { Voice, voiceEngine } from "../oddvoices/oddvoicesUtils";
import { pronunciationKey } from "../oddvoices/pronouncedLyrics";
import { usePlayback } from "../playback/usePlayback";
import { SAMPLES_BY_ID, type SampleScore } from "../samples";
import { openScore, type OpenedScore } from "../scoreFiles";
import type { ScoreParts } from "../components/App/readScore";
import { barStartSeconds } from "./bars";
import { TOOLS } from "./definitions";
import { type LyricsEdit, editedPart, partLyrics } from "./lyrics";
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
    isLoadingApp: boolean;
};

export interface AgentToolsProps {
    singer: SingerState & {
        loadScore: (fileName: string, score: string | Promise<OpenedScore>) => Promise<LoadOutcome>;
        setCustomVoicePerPart: React.Dispatch<React.SetStateAction<Array<Voice | undefined>>>;
        setScoreLanguage: (language: string) => void;
        setPartLanguage: (splitIndex: number, language: string | undefined) => void;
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
        scoreLanguage: singer.scoreLanguage,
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

    /** Refuses to replace a score whose lyrics the user edited, unless the agent says the user agreed. */
    const keepEdits = (discardEdits: boolean | undefined) => {
        const edited = latest.current.oddVoiceOutputs.some(
            (part) =>
                part.output.lyrics !== part.generatedLyrics || Object.keys(part.wordLanguageOverrides ?? {}).length > 0
        );
        if (edited && discardEdits !== true) {
            throw new Error(
                "The user edited the open score's lyrics, and loading another score loses those edits. " +
                    "Ask the user first; if they agree, call again with discard_edits set to true."
            );
        }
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
                let language: { override: string | undefined } | undefined;
                if (change.lyrics_language !== undefined) {
                    // Sinsy sings in it; oddvoices pronounces the part's words in it (oddvoices-other-scripts).
                    const wanted = String(change.lyrics_language);
                    const override = wanted.trim().toLowerCase() === "score" ? undefined : resolveLanguage(wanted);
                    if (override !== state.oddVoiceOutputs[index].lyricsLanguageOverride) language = { override };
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

            const changed = planned
                .filter(({ voice, language }) => voice || language)
                .map(({ index, voice, language }) => ({
                    i: index,
                    voiceChanged: !!voice,
                    language,
                    // Where a language change makes no difference to oddvoices (its words stay English), nothing is
                    // sung again.
                    sinsy: voiceEngine(voice ?? state.customVoicePerPart[index] ?? Voice.air) === "sinsy",
                    key: pronunciationKey(state.oddVoiceOutputs[index].uscore),
                    audio: state.audioOutputs[index],
                    error: state.partErrors[index],
                }));
            const voices = planned.filter((plan) => plan.voice);
            if (voices.length > 0) {
                singer.setCustomVoicePerPart((previous) => {
                    const next = [...previous];
                    for (const { index, voice } of voices) next[index] = voice;
                    return next;
                });
            }
            for (const { index, language } of planned) {
                if (language) singer.setPartLanguage(index, language.override);
            }
            for (const { index, change } of planned) {
                const mixChange = {
                    ...(change.muted !== undefined ? { muted: !!change.muted } : {}),
                    ...(change.solo !== undefined ? { soloed: !!change.solo } : {}),
                    ...(change.volume !== undefined ? { volume: change.volume } : {}),
                };
                if (Object.keys(mixChange).length > 0) engine.setPartMix(index, mixChange);
            }
            await waitFor(
                (committed) =>
                    committed.mix === engine.getSnapshot().mix &&
                    changed.every(
                        ({ i, language }) =>
                            !language || committed.oddVoiceOutputs[i]?.lyricsLanguageOverride === language.override
                    ),
                { signal, timeoutMs: COMMIT_WAIT_MS }
            );
            const committedParts = latest.current.oddVoiceOutputs;
            const before = changed.filter(
                ({ i, voiceChanged, sinsy, key }) =>
                    voiceChanged || sinsy || pronunciationKey(committedParts[i]?.uscore ?? "") !== key
            );
            await waitFor(
                (committed) =>
                    before.every(
                        ({ i, audio, error }) =>
                            committed.audioOutputs[i] !== audio ||
                            (!!committed.partErrors[i] && committed.partErrors[i] !== error)
                    ),
                { signal, timeoutMs: SINGING_WAIT_MS }
            );
            return summary();
        },
    });

    useWebMCP<{ language: string }>({
        ...TOOLS.set_score_language,
        enabled: hasScore,
        execute: async ({ language }, { signal }) => {
            const code = resolveLanguage(language);
            const state = latest.current;
            if (state.scoreLanguage?.language === code) return summary();
            const parts = state.oddVoiceOutputs.map((part, i) => ({
                i,
                followsScore: !part.lyricsLanguageOverride,
                sinsy: voiceEngine(state.customVoicePerPart[i] ?? Voice.air) === "sinsy",
                key: pronunciationKey(part.uscore),
                audio: state.audioOutputs[i],
                error: state.partErrors[i],
            }));
            singer.setScoreLanguage(code);
            await waitFor((committed) => committed.scoreLanguage?.language === code, {
                signal,
                timeoutMs: COMMIT_WAIT_MS,
            });
            // Sung again: Sinsy parts that follow the score, and oddvoices parts whose words it now pronounces
            // differently (oddvoices-other-scripts).
            const committedParts = latest.current.oddVoiceOutputs;
            const before = parts.filter(
                ({ i, followsScore, sinsy, key }) =>
                    followsScore && (sinsy || pronunciationKey(committedParts[i]?.uscore ?? "") !== key)
            );
            await waitFor(
                (committed) =>
                    before.every(
                        ({ i, audio, error }) =>
                            committed.audioOutputs[i] !== audio ||
                            (!!committed.partErrors[i] && committed.partErrors[i] !== error)
                    ),
                { signal, timeoutMs: SINGING_WAIT_MS }
            );
            return summary();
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
            const next = editedPart(
                state.oddVoiceOutputs[index],
                partNames(state.oddVoiceOutputs)[index],
                state.customVoicePerPart[index] ?? Voice.air,
                edit
            );
            if (!next) return lyricsOf(index);
            const before = { audio: state.audioOutputs[index], error: state.partErrors[index] };
            // As the dialog saves: the part is replaced with its edited version, and sung again.
            singer.setOddVoiceOutputs((previous) => previous.map((p, i) => (i === index ? next : p)));
            await waitFor((committed) => committed.oddVoiceOutputs[index] === next, {
                signal,
                timeoutMs: COMMIT_WAIT_MS,
            });
            await waitFor(
                (committed) =>
                    committed.audioOutputs[index] !== before.audio ||
                    (!!committed.partErrors[index] && committed.partErrors[index] !== before.error),
                { signal, timeoutMs: SINGING_WAIT_MS }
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

const NO_PLAYBACK: ScoreState["playback"] = {
    state: "stopped",
    position: 0,
    duration: 0,
    mix: new Map(),
};
