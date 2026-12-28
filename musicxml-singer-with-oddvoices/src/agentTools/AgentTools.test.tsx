import fs from "node:fs";
import { resolve } from "node:path";

import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSinger } from "../components/App/useSinger";
import { Voice } from "../oddvoices/oddvoicesUtils";
import { createToneWav } from "../oddvoices/fakeOddvoicesClient";
import type { SynthesisInput } from "../oddvoices/synthesisClient";
import { PlaybackEngine } from "../playback/engine";
import { PlaybackProvider } from "../playback/PlaybackProvider";
import { fakeContextFactory, manualTimer } from "../playback/testing/fakeAudioContext";
import type { SampleScore } from "../samples";
import { SCORE_FILE_MESSAGES } from "../scoreFiles/errors";
import { containerXml, makeZip } from "../scoreFiles/testZip";
import { AgentTools, MAX_MUSICXML_BYTES } from "./AgentTools";
import { SAMPLE_IDS, TOOLS } from "./definitions";
import { installFakeModelContext } from "./testing/fakeModelContext";
import type { PartLyrics } from "./lyrics";
import type { ScoreSummary } from "./scoreSummary";

// Synthesis is replaced: each test decides what a voice sings, or when.
const { sing } = vi.hoisted(() => ({ sing: vi.fn() }));
vi.mock("../oddvoices", () => ({
    DEFAULT_VOICE: "air",
    useOddVoicesApp: () => ({
        isLoadingApp: false,
        appLoadFailed: false,
        retryApp: vi.fn(),
        isLoadingVoice: false,
        voiceLoadingFailed: false,
        failedVoices: [],
        retryFailedVoices: vi.fn(),
        generateVoice: sing,
    }),
}));

const sampleText = (file: string) => fs.readFileSync(resolve(__dirname, "../../public/samples", file), "utf8");
const TONE = createToneWav(440, 2, 1000);
/** Each sung part is new audio, as the engines return. */
const AUDIO = () => TONE.slice();

/** A promise the test settles: a voice that is still singing. */
const deferred = <T,>() => {
    let resolveIt!: (value: T) => void;
    let rejectIt!: (error: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolveIt = res;
        rejectIt = rej;
    });
    return { promise, resolve: resolveIt, reject: rejectIt };
};

/** The app's state and tools, with the parts listed the way the page lists them (for "shown before it resolves"). */
function Harness({ engine }: { engine: PlaybackEngine<number> }) {
    const singer = useSinger();
    const loadSample = React.useCallback(
        async (sample: SampleScore) => singer.loadScore(sample.file, sampleText(sample.file)),
        [singer]
    );
    return (
        <PlaybackProvider
            audioOutputs={singer.audioOutputs}
            regeneratingParts={singer.regeneratingParts}
            scoreVersion={singer.scoreVersion}
            engine={engine}
        >
            <AgentTools singer={singer} loadSample={loadSample} playCheckMs={30} />
            {singer.uploadError && <p role="alert">{singer.uploadError}</p>}
            <button
                onClick={() =>
                    singer.setOddVoiceOutputs((parts) =>
                        parts.map((part, i) =>
                            i === 0 ? { ...part, output: { ...part.output, lyrics: "la la" } } : part
                        )
                    )
                }
            >
                Edit the first part's lyrics
            </button>
            <ul aria-label="Parts">
                {singer.oddVoiceOutputs.map((part, i) => (
                    <li key={i}>
                        {part.splitParams.partName}: {singer.customVoicePerPart[i] ?? Voice.air}
                    </li>
                ))}
            </ul>
        </PlaybackProvider>
    );
}

const setup = (contextOptions: Parameters<typeof fakeContextFactory>[0] = {}) => {
    const factory = fakeContextFactory(contextOptions);
    const engine = new PlaybackEngine<number>({ createContext: factory.create, startTimer: manualTimer().start });
    const modelContext = installFakeModelContext();
    render(<Harness engine={engine} />);
    return { engine, factory, ...modelContext };
};

const summaryOf = (result: { value: unknown; isError: boolean; text?: string }) => {
    expect(result.isError, result.text).toBe(false);
    return result.value as ScoreSummary;
};

describe("AgentTools", () => {
    let modelContext: ReturnType<typeof installFakeModelContext> | undefined;

    beforeEach(() => {
        // Tools are called from outside React, as an agent calls them: React renders on its own schedule, not act()'s.
        (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
        sing.mockReset();
        sing.mockImplementation(async () => AUDIO());
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
    });

    afterEach(() => {
        (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
        modelContext?.uninstall();
        modelContext = undefined;
        vi.restoreAllMocks();
    });

    const start = (contextOptions?: Parameters<typeof fakeContextFactory>[0]) => {
        const app = setup(contextOptions);
        modelContext = app;
        return app;
    };

    it("registers nothing and logs nothing in a browser without WebMCP", async () => {
        const error = vi.spyOn(console, "error");
        const factory = fakeContextFactory();
        const engine = new PlaybackEngine<number>({ createContext: factory.create, startTimer: manualTimer().start });
        render(<Harness engine={engine} />);
        await new Promise((done) => setTimeout(done, 50));
        expect("modelContext" in document).toBe(false);
        expect(error).not.toHaveBeenCalled();
        expect(console.warn).not.toHaveBeenCalled();
    });

    it("offers the loading tools at first, and the score tools once a score is loaded", async () => {
        const app = start();
        await waitFor(() => expect(app.names()).toEqual(["load_musicxml", "load_sample", "load_score_from_url"]));

        const summary = summaryOf(await app.call("load_sample", { sample: "satb-short" }));

        expect(summary.parts.map((part) => part.part)).toEqual(["Soprano", "Alto", "Tenor", "Bass"]);
        await waitFor(() =>
            expect(app.names()).toEqual([
                "control_playback",
                "download_part",
                "edit_lyrics",
                "get_lyrics",
                "get_score",
                "load_musicxml",
                "load_sample",
                "load_score_from_url",
                "set_bars_language",
                "set_score_language",
                "update_parts",
            ])
        );
    });

    it("loads a sample, shows its parts and answers once they are sung", async () => {
        const app = start();
        const singing = deferred<Uint8Array>();
        sing.mockReturnValue(singing.promise);
        await waitFor(() => expect(app.tools.has("load_sample")).toBe(true));

        let settled = false;
        let result!: Awaited<ReturnType<typeof app.call>>;
        const call = app.call("load_sample", { sample: "language-he" }).then((value) => {
            settled = true;
            result = value;
        });
        await waitFor(() => expect(screen.getByRole("list", { name: "Parts" })).toHaveTextContent("Melody: air"));
        expect(settled).toBe(false);

        singing.resolve(AUDIO());
        await call;
        const summary = summaryOf(result);
        expect(summary.lyrics_language).toEqual({ code: "he", name: "Hebrew", guessed: true });
        expect(summary.parts).toEqual([{ part: "Melody", voice: "air", status: "ready" }]);
        expect(summary.playback).toEqual({ state: "stopped", position_seconds: 0, duration_seconds: 2 });
    });

    it("offers every sample in the load_sample enum", () => {
        expect(TOOLS.load_sample.inputSchema.properties.sample.enum).toEqual(SAMPLE_IDS);
        expect(SAMPLE_IDS).toContain("satb-short");
        expect(SAMPLE_IDS).toContain("language-he");
    });

    it("loads MusicXML text, and fails with the upload's message when it isn't MusicXML", async () => {
        const app = start();
        await waitFor(() => expect(app.tools.has("load_musicxml")).toBe(true));

        const bad = await app.call("load_musicxml", { file_name: "notes.txt", musicxml: "hello" });
        expect(bad.isError).toBe(true);
        expect(screen.getByRole("alert")).toHaveTextContent(bad.text ?? "");

        const big = await app.call("load_musicxml", {
            file_name: "big.musicxml",
            musicxml: "x".repeat(MAX_MUSICXML_BYTES + 1),
        });
        expect(big).toMatchObject({ isError: true, text: expect.stringContaining("over 5 MB") });

        const good = summaryOf(
            await app.call("load_musicxml", { file_name: "Ave.musicxml", musicxml: sampleText("satb-short.musicxml") })
        );
        expect(good.parts).toHaveLength(4);
    });

    it("loads a score from a link, and says what to do when the site won't share it", async () => {
        const app = start();
        await waitFor(() => expect(app.tools.has("load_score_from_url")).toBe(true));
        const fetchMock = vi.spyOn(globalThis, "fetch");

        const insecure = await app.call("load_score_from_url", { url: "http://example.com/a.musicxml" });
        expect(insecure).toMatchObject({ isError: true, text: expect.stringContaining("https") });

        fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
        const blocked = await app.call("load_score_from_url", { url: "https://example.com/a.musicxml" });
        expect(blocked).toMatchObject({ isError: true, text: expect.stringContaining("doesn't let other pages read") });

        fetchMock.mockResolvedValueOnce(new Response("not found", { status: 404 }));
        const missing = await app.call("load_score_from_url", { url: "https://example.com/a.musicxml" });
        expect(missing).toMatchObject({ isError: true, text: expect.stringContaining("404") });

        fetchMock.mockResolvedValueOnce(new Response("PK\u0003\u0004zip", { status: 200 }));
        const damaged = await app.call("load_score_from_url", { url: "https://example.com/Ave.mxl" });
        expect(damaged).toMatchObject({ isError: true, text: SCORE_FILE_MESSAGES.damaged("Ave.mxl") });

        fetchMock.mockResolvedValueOnce(new Response(new Uint8Array(MAX_MUSICXML_BYTES + 1), { status: 200 }));
        const tooBig = await app.call("load_score_from_url", { url: "https://example.com/big.mxl" });
        expect(tooBig).toMatchObject({ isError: true, text: expect.stringContaining("over 5 MB") });

        const mxl = await makeZip([
            { name: "satb-short.musicxml", data: sampleText("satb-short.musicxml") },
            { name: "META-INF/container.xml", data: containerXml({ path: "satb-short.musicxml" }) },
        ]);
        fetchMock.mockResolvedValueOnce(new Response(mxl, { status: 200 }));
        const compressed = summaryOf(await app.call("load_score_from_url", { url: "https://example.com/satb.mxl" }));
        expect(compressed.parts).toHaveLength(4);

        fetchMock.mockResolvedValueOnce(new Response(sampleText("satb-short.musicxml"), { status: 200 }));
        const good = summaryOf(
            await app.call("load_score_from_url", { url: "https://example.com/scores/Ave%20Maria.musicxml?dl=1" })
        );
        expect(good.parts).toHaveLength(4);
        expect(fetchMock).toHaveBeenLastCalledWith(
            "https://example.com/scores/Ave%20Maria.musicxml?dl=1",
            expect.objectContaining({ credentials: "omit" })
        );
        fetchMock.mockRestore();
    });

    it("opens songs from singing editors by address, and says what was left out of them", async () => {
        const app = start();
        await waitFor(() => expect(app.tools.has("load_score_from_url")).toBe(true));
        const fetchMock = vi.spyOn(globalThis, "fetch");
        const fixture = (name: string) => fs.readFileSync(resolve(__dirname, "../../e2e/fixtures", name));

        fetchMock.mockResolvedValueOnce(new Response(fixture("night-train.ustx"), { status: 200 }));
        const project = summaryOf(await app.call("load_score_from_url", { url: "https://example.com/night.ustx" }));
        expect(project.parts.map(({ part }) => part)).toEqual(["Lead", "Harmony"]);
        const note =
            "Opened with its notes and words. Not used here: pitch bends, vibrato, expressions and audio tracks.";
        expect(project.import_note).toBe(note);
        await waitFor(() => expect(app.tools.has("get_score")).toBe(true));
        expect(summaryOf(await app.call("get_score", {})).import_note).toBe(note);

        fetchMock.mockResolvedValueOnce(new Response(fixture("sakura-shift-jis.ust"), { status: 200 }));
        const song = summaryOf(await app.call("load_score_from_url", { url: "https://example.com/sakura.ust" }));
        expect(song.parts).toHaveLength(1);
        expect(song.lyrics_language?.code).toBe("ja");
        expect(song).not.toHaveProperty("import_note");

        fetchMock.mockResolvedValueOnce(new Response("[#VERSION]\n[#SETTING]\n[#TRACKEND]\n", { status: 200 }));
        const empty = await app.call("load_score_from_url", { url: "https://example.com/empty.ust" });
        expect(empty).toMatchObject({ isError: true, text: SCORE_FILE_MESSAGES.noNotes("empty.ust") });
        fetchMock.mockRestore();
    });

    it("opens MuseScore scores by address, compressed or not", async () => {
        const app = start();
        await waitFor(() => expect(app.tools.has("load_score_from_url")).toBe(true));
        const fetchMock = vi.spyOn(globalThis, "fetch");
        const score = fs.readFileSync(resolve(__dirname, "../../e2e/fixtures/evening-song.mscx"), "utf8");
        const mscz = await makeZip([{ name: "Evening song.mscx", data: score }]);

        for (const [name, body] of [
            ["evening.mscz", mscz],
            ["evening.mscx", score],
        ] as const) {
            fetchMock.mockResolvedValueOnce(new Response(body, { status: 200 }));
            const opened = summaryOf(await app.call("load_score_from_url", { url: `https://example.com/${name}` }));
            expect(opened.parts.map(({ part }) => part)).toEqual(["Soprano", "Alto", "Tenor", "Bass"]);
            expect(opened).not.toHaveProperty("import_note");
        }

        fetchMock.mockResolvedValueOnce(new Response(score.replace("4.60", "2.06"), { status: 200 }));
        const old = await app.call("load_score_from_url", { url: "https://example.com/old.mscx" });
        expect(old).toMatchObject({ isError: true, text: SCORE_FILE_MESSAGES.oldMuseScore("old.mscx") });
        fetchMock.mockRestore();
    });

    describe("with the choir sample loaded", () => {
        const loaded = async (contextOptions?: Parameters<typeof fakeContextFactory>[0]) => {
            const app = start(contextOptions);
            await waitFor(() => expect(app.tools.has("load_sample")).toBe(true));
            await app.call("load_sample", { sample: "satb-short" });
            await waitFor(() => expect(app.tools.has("update_parts")).toBe(true));
            return app;
        };

        it("won't replace edited lyrics unless the user agreed", async () => {
            const app = await loaded();
            screen.getByRole("button", { name: "Edit the first part's lyrics" }).click();
            await waitFor(() => expect(sing.mock.calls.length).toBeGreaterThan(4));

            const refused = await app.call("load_sample", { sample: "language-he" });
            expect(refused).toMatchObject({ isError: true, text: expect.stringContaining("discard_edits") });
            expect(screen.getByRole("list", { name: "Parts" })).toHaveTextContent("Soprano");

            const loaded2 = summaryOf(await app.call("load_sample", { sample: "language-he", discard_edits: true }));
            expect(loaded2.parts.map((part) => part.part)).toEqual(["Melody"]);
        });

        it("marks every tool that returns the score's own text as untrusted content", async () => {
            const app = await loaded();
            const untrusted = [...app.tools.values()]
                .filter((tool) => tool.annotations?.untrustedContentHint)
                .map((tool) => tool.name)
                .sort();
            // load_sample returns the app's own samples; control_playback returns times only.
            expect(untrusted).toEqual([
                "download_part",
                "edit_lyrics",
                "get_lyrics",
                "get_score",
                "load_musicxml",
                "load_score_from_url",
                "set_bars_language",
                "set_score_language",
                "update_parts",
            ]);
        });

        it("reports the score as read-only, untrusted content with an output schema", async () => {
            const app = await loaded();
            const tool = app.tools.get("get_score");
            expect(tool?.annotations).toEqual({ readOnlyHint: true, untrustedContentHint: true });
            expect(tool?.outputSchema).toBeDefined();
            const { value } = await app.call("get_score");
            expect(JSON.stringify(value).length, "within the 1,500-character output budget").toBeLessThanOrEqual(1500);
            expect((value as ScoreSummary).parts.map((part) => [part.part, part.voice, part.status])).toEqual([
                ["Soprano", "air", "ready"],
                ["Alto", "air", "ready"],
                ["Tenor", "air", "ready"],
                ["Bass", "air", "ready"],
            ]);
        });

        it("switches a part to Sinsy and answers once it is sung again", async () => {
            const app = await loaded();
            const singing = deferred<Uint8Array>();
            sing.mockImplementation((_: SynthesisInput, voice: Voice) =>
                voice === Voice.sinsy ? singing.promise : Promise.resolve(AUDIO())
            );

            let result: Awaited<ReturnType<typeof app.call>> | undefined;
            const call = app.call("update_parts", { parts: [{ part: "bass", voice: "sinsy" }] }).then((value) => {
                result = value;
            });
            await waitFor(() => expect(screen.getByRole("list", { name: "Parts" })).toHaveTextContent("Bass: sinsy"));
            expect(result).toBeUndefined();
            // The card can show the new voice a moment before the part starts singing again, so poll for it.
            await waitFor(async () => {
                const midway = await app.call("get_score");
                expect((midway.value as ScoreSummary).parts[3]).toMatchObject({ voice: "sinsy", status: "generating" });
            });
            expect(result).toBeUndefined();

            singing.resolve(AUDIO());
            await call;
            expect(summaryOf(result!).parts[3]).toMatchObject({ part: "Bass", voice: "sinsy", status: "ready" });
        });

        it("reports a Sinsy failure, with the voice the part still uses", async () => {
            const app = await loaded();
            sing.mockImplementation((_: SynthesisInput, voice: Voice) =>
                voice === Voice.sinsy ? Promise.reject(new Error("no dictionary")) : Promise.resolve(AUDIO())
            );
            const summary = summaryOf(await app.call("update_parts", { parts: [{ part: "Alto", voice: "sinsy" }] }));
            await waitFor(() => expect(screen.getByRole("list", { name: "Parts" })).toHaveTextContent("Alto: air"));
            expect(summary.parts[1].error).toContain("no dictionary");
            expect(summary.parts[1].error).toContain("air");
        });

        it("stops waiting when the agent cancels, and keeps the change", async () => {
            const app = await loaded();
            sing.mockImplementation((_: SynthesisInput, voice: Voice) =>
                voice === Voice.sinsy ? new Promise(() => undefined) : Promise.resolve(AUDIO())
            );
            const controller = new AbortController();
            const call = app.call("update_parts", { parts: [{ part: "Tenor", voice: "sinsy" }] }, controller.signal);
            await waitFor(() => expect(screen.getByRole("list", { name: "Parts" })).toHaveTextContent("Tenor: sinsy"));
            controller.abort(new DOMException("Cancelled", "AbortError"));
            await expect(call).rejects.toThrow("Cancelled");
            expect(screen.getByRole("list", { name: "Parts" })).toHaveTextContent("Tenor: sinsy");
        });

        it("changes several parts' mix in one call", async () => {
            const app = await loaded();
            const summary = summaryOf(
                await app.call("update_parts", {
                    parts: [
                        { part: "Soprano", muted: true },
                        { part: "2", solo: true, volume: 0.5 },
                    ],
                })
            );
            // The mix is listed only where it differs from the default.
            expect(summary.parts.slice(0, 3)).toEqual([
                { part: "Soprano", voice: "air", status: "ready", muted: true },
                { part: "Alto", voice: "air", status: "ready", solo: true, volume: 0.5 },
                { part: "Tenor", voice: "air", status: "ready" },
            ]);
            expect(sing).toHaveBeenCalledTimes(4);
        });

        it("gives an oddvoices part a language, in which it pronounces its words (oddvoices-other-scripts 4.5)", async () => {
            const app = await loaded();
            const calls = sing.mock.calls.length;
            // Latin letters in a Hebrew part stay English, so nothing is sung again.
            const hebrew = summaryOf(
                await app.call("update_parts", {
                    parts: [
                        { part: "Soprano", muted: true },
                        { part: "Alto", lyrics_language: "Hebrew" },
                    ],
                })
            );
            expect(hebrew.parts[0].muted).toBe(true);
            expect(hebrew.parts[1]).toMatchObject({ voice: "air", lyrics_language: "he", status: "ready" });
            expect(sing.mock.calls.length).toBe(calls);
            // In Spanish they are pronounced as Spanish: the alto is sung again.
            const spanish = summaryOf(
                await app.call("update_parts", { parts: [{ part: "Alto", lyrics_language: "es" }] })
            );
            expect(spanish.parts[1]).toMatchObject({ voice: "air", lyrics_language: "es", status: "ready" });
            expect(sing.mock.calls.length).toBe(calls + 1);
            const lyrics = (await app.call("get_lyrics", { part: "Alto" })).value as PartLyrics;
            expect(lyrics.words?.[0]).toMatchObject({ word: 1, language: "es" });
        });

        it("names the parts when an agent asks for one that isn't there", async () => {
            const app = await loaded();
            const result = await app.call("update_parts", { parts: [{ part: "Baritone", muted: true }] });
            expect(result.isError).toBe(true);
            expect(result.text).toBe(
                'The score has no part "Baritone". Its parts are "Soprano", "Alto", "Tenor", "Bass".'
            );
        });

        it("sings a Sinsy part in a language given by name, and the score in another", async () => {
            const app = await loaded();
            const part = summaryOf(
                await app.call("update_parts", {
                    parts: [{ part: "Soprano", voice: "sinsy", lyrics_language: "Hebrew" }],
                })
            );
            expect(part.parts[0]).toMatchObject({ voice: "sinsy", lyrics_language: "he", status: "ready" });

            await app.call("update_parts", { parts: [{ part: "Alto", voice: "sinsy" }] });
            const calls = sing.mock.calls.length;
            const score = summaryOf(await app.call("set_score_language", { language: "es" }));
            expect(score.lyrics_language).toEqual({ code: "es", name: "Spanish (Spain)", guessed: false });
            // The soprano has its own language. The alto follows the score in Sinsy, and the tenor and bass, on oddvoices,
            // now pronounce their words in it too (oddvoices-other-scripts 4.1).
            expect(sing.mock.calls.length).toBe(calls + 3);
        });

        it("reads and edits a part's lyrics, answers once it is sung again, and puts back the score's", async () => {
            const app = await loaded();
            const lyricsOf = (result: Awaited<ReturnType<typeof app.call>>) => {
                expect(result.isError, result.text).toBe(false);
                return result.value as PartLyrics;
            };
            const read = lyricsOf(await app.call("get_lyrics", { part: "Alto" }));
            expect(read).toMatchObject({ part: "Alto", voice: "air", edited: false, status: "ready" });
            expect(read.lyrics).toContain("Sing we now");
            expect(read.words).toBeUndefined();

            const singing = deferred<Uint8Array>();
            sing.mockImplementation(() => singing.promise);
            let result: Awaited<ReturnType<typeof app.call>> | undefined;
            const call = app.call("edit_lyrics", { part: "Alto", lyrics: "la la la" }).then((value) => {
                result = value;
            });
            await waitFor(() => expect(sing.mock.calls.at(-1)?.[0].oddVoiceJson.lyrics).toBe("la la la"));
            expect(result).toBeUndefined();
            singing.resolve(AUDIO());
            await call;
            expect(lyricsOf(result!)).toMatchObject({ lyrics: "la la la", edited: true, status: "ready" });

            sing.mockImplementation(async () => AUDIO());
            const calls = sing.mock.calls.length;
            expect(lyricsOf(await app.call("edit_lyrics", { part: "Alto", lyrics: "la la la" })).edited).toBe(true);
            expect(sing.mock.calls.length, "an edit that changes nothing sings nothing").toBe(calls);

            const restored = lyricsOf(await app.call("edit_lyrics", { part: "Alto", restore: true }));
            expect(restored).toMatchObject({ lyrics: read.lyrics, edited: false, status: "ready" });
        });

        it("chooses a Sinsy part's word languages, and says when the lyrics don't fit its notes", async () => {
            const app = await loaded();
            await app.call("update_parts", { parts: [{ part: "Bass", voice: "sinsy" }] });
            const read = (await app.call("get_lyrics", { part: "Bass" })).value as PartLyrics;
            expect(read.syllables_sung).toBeGreaterThan(3);
            expect(read.words?.[0]).toMatchObject({ word: 1, text: "Sing" });
            expect(read.note).toBeUndefined();

            const chosen = (await app.call("edit_lyrics", {
                part: "Bass",
                word_languages: [{ word: 1, language: "es" }],
            })) as { value: PartLyrics; isError: boolean };
            expect(chosen.isError).toBe(false);
            // The words are the score's own still: only their language changed.
            expect(chosen.value.edited).toBe(false);
            expect(chosen.value.words?.[0]).toEqual({ word: 1, text: "Sing", language: "es", chosen: true });

            const short = (await app.call("edit_lyrics", { part: "Bass", lyrics: "la la" })).value as PartLyrics;
            expect(short.note).toContain(`This part sings ${read.syllables_sung} syllables`);
            expect(short.words?.[0], "the word's language stays with its syllable").toMatchObject({ language: "es" });

            const automatic = (
                await app.call("edit_lyrics", {
                    part: "Bass",
                    word_languages: [{ word: 1, language: "auto" }],
                })
            ).value as PartLyrics;
            expect(automatic.words?.[0].chosen).toBeUndefined();
        });

        it("sings some bars in another language, in every part or some, and lists the changes (align-lyrics-languages)", async () => {
            const app = await loaded();
            const calls = sing.mock.calls.length;
            const every = summaryOf(await app.call("set_bars_language", { from_bar: 2, to_bar: 3, language: "Spanish" }));
            expect(every.language_changes).toEqual([{ language: "es", where: "Bars 2 to 3", parts: "All parts" }]);
            expect(every.lyrics_language).toMatchObject({ code: "en" });
            expect(every.parts.every(({ status }) => status === "ready")).toBe(true);
            expect(sing.mock.calls.length, "every part has words there").toBe(calls + 4);

            const tenor = summaryOf(
                await app.call("set_bars_language", { from_bar: 3, language: "de", parts: ["Tenor"] })
            );
            expect(tenor.language_changes).toContainEqual({ language: "de", where: "Bar 3", parts: "Tenor" });
            expect(sing.mock.calls.length, "only the tenor sings something else").toBe(calls + 5);
            const { words } = (await app.call("get_lyrics", { part: "Tenor" })).value as PartLyrics;
            expect(new Set(words?.map(({ language }) => language))).toEqual(new Set(["en", "es", "de"]));

            // Back to the song's language: nothing is listed, and every part sings what it did at first.
            await app.call("set_bars_language", { from_bar: 3, language: "auto", parts: ["Tenor"] });
            const back = summaryOf(await app.call("set_bars_language", { from_bar: 2, to_bar: 3, language: "auto" }));
            expect(back.language_changes).toBeUndefined();
        });

        it("refuses bars and parts the score doesn't have", async () => {
            const app = await loaded();
            expect(await app.call("set_bars_language", { from_bar: 2, to_bar: 40, language: "es" })).toMatchObject({
                isError: true,
                text: "The score has no bars 2 to 40. Its bars are numbered 1 to 8.",
            });
            expect(
                await app.call("set_bars_language", { from_bar: 2, language: "es", parts: ["Baritone"] })
            ).toMatchObject({ isError: true, text: expect.stringContaining('no part "Baritone"') });
        });

        it("asks before another score replaces the languages the user chose", async () => {
            const app = await loaded();
            await app.call("set_bars_language", { from_bar: 2, language: "es" });
            expect(await app.call("load_sample", { sample: "satb-short" })).toMatchObject({
                isError: true,
                text: expect.stringContaining("discard_edits"),
            });
        });

        it("refuses lyrics edits it can't make, and changes nothing", async () => {
            const app = await loaded();
            const calls = sing.mock.calls.length;
            const refused = async (args: Record<string, unknown>, text: string) =>
                expect(await app.call("edit_lyrics", { part: "Tenor", ...args })).toMatchObject({
                    isError: true,
                    text: expect.stringContaining(text),
                });
            await refused({}, "Pass lyrics, restore or word_languages");
            await refused({ lyrics: "  " }, "restore: true");
            await refused({ lyrics: "la", restore: true }, "not both");
            await app.call("update_parts", { parts: [{ part: "Tenor", voice: "sinsy" }] });
            await refused({ word_languages: [{ word: 999, language: "es" }] }, "There is no word 999");
            await refused({ word_languages: [{ word: 1, language: "zzz" }] }, "Sinsy doesn't sing");
            expect((await app.call("get_lyrics", { part: "Tenor" })).value).toMatchObject({ edited: false });
            expect(sing.mock.calls.length, "only the voice change sang").toBe(calls + 1);
        });

        it("plays and pauses, and says when the browser blocks sound", async () => {
            const app = await loaded();
            const playing = app.call("control_playback", { action: "play" });
            setTimeout(() => app.factory.context.advanceTo(0.5), 5);
            const played = await playing;
            expect(played).toMatchObject({ isError: false, value: { state: "playing" } });
            const paused = await app.call("control_playback", { action: "pause" });
            expect(paused.value).toEqual({ state: "paused", position_seconds: 0.5, duration_seconds: 2 });
        });

        it("moves to a bar by the number printed in the score, and names the bars when there's no such bar", async () => {
            const app = await loaded();
            const seek = vi.spyOn(app.engine, "seek");
            const moved = await app.call("control_playback", { action: "seek", bar: 1 });
            expect(moved).toMatchObject({ isError: false, value: { position_seconds: 0 } });
            expect(seek).toHaveBeenLastCalledWith(0);
            await app.call("control_playback", { action: "seek", bar: 3 });
            // satb-short is 4/4 at 120 beats a minute: bar 3 starts after four seconds.
            expect(seek).toHaveBeenLastCalledWith(4);

            const missing = await app.call("control_playback", { action: "seek", bar: 40 });
            expect(missing).toMatchObject({
                isError: true,
                text: "The score has no bar 40. Its bars are numbered 1 to 8.",
            });
            const both = await app.call("control_playback", { action: "seek", bar: 2, seconds: 1 });
            expect(both).toMatchObject({ isError: true, text: "Give seconds or bar, not both." });
        });

        it("asks for a tap when the browser won't start audio", async () => {
            const app = await loaded({ rejectResume: true });
            const result = await app.call("control_playback", { action: "play" });
            expect(result).toMatchObject({ isError: true, text: expect.stringContaining("presses Play") });
            expect(app.engine.getSnapshot().state).toBe("paused");
        });

        it("downloads a part under the part menu's file name", async () => {
            const app = await loaded();
            const createObjectURL = vi.fn(() => "blob:part");
            Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
            const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

            const result = await app.call("download_part", { part: "Tenor", format: "wav" });

            expect(result.value).toEqual({ file_name: "Tenor.wav" });
            expect(click).toHaveBeenCalledTimes(1);
            expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
        });
    });
});
