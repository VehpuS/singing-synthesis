import React from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Part } from ".";
import { Voice } from "../../oddvoices/oddvoicesUtils";
import { createToneWav } from "../../oddvoices/fakeOddvoicesClient";
import { PlaybackEngine } from "../../playback/engine";
import { PlaybackProvider } from "../../playback/PlaybackProvider";
import { fakeContextFactory } from "../../playback/testing/fakeAudioContext";
import { type ScorePart, lyricsWords } from "../App/readScore";

describe("Part", () => {
    it("renders the Part component", () => {
        render(
            <Part
                splitIndex={0}
                output={{
                    lyrics: "",
                    events: [],
                }}
                splitParams={{
                    partIdx: 0,
                    partName: "Soprano",
                    voice: 1,
                    chordLevel: 1,
                    largestChordLvl: 1,
                    numVoices: 1,
                }}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );

        // screen.debug();
        expect(screen.queryByText(/no lyrics/)).toBeNull();
    });

    it("says when the score gives the part no lyrics", () => {
        render(
            <Part
                splitIndex={0}
                output={{ lyrics: "ah ah", events: [] }}
                splitParams={{
                    partIdx: 0,
                    partName: "Piano",
                    voice: 1,
                    chordLevel: 1,
                    largestChordLvl: 1,
                    numVoices: 1,
                }}
                hasNoLyrics
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.getByText("This part has no lyrics in the score, so it is sung on “ah”.")).toBeTruthy();
    });

    it("says when an oddvoices voice sings the score's words on 'ah'", () => {
        render(
            <Part
                splitIndex={0}
                output={{ lyrics: "ah ah", events: [] }}
                splitParams={{
                    partIdx: 0,
                    partName: "Soprano",
                    voice: 1,
                    chordLevel: 1,
                    largestChordLvl: 1,
                    numVoices: 1,
                }}
                hasNonLatinLyrics
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.getByText(/This part’s words aren’t in English letters/)).toBeTruthy();
        // It points to the part's language, not to another voice (keep-voice-every-language).
        expect(screen.getByText(/Choose their language with Lyrics language/)).toBeTruthy();
        expect(screen.queryByText(/Sinsy/)).toBeNull();
    });

    it("says nothing about letters when the part is sung by Sinsy", () => {
        render(
            <Part
                splitIndex={0}
                output={{ lyrics: "ah ah", events: [] }}
                splitParams={{
                    partIdx: 0,
                    partName: "Soprano",
                    voice: 1,
                    chordLevel: 1,
                    largestChordLvl: 1,
                    numVoices: 1,
                }}
                hasNonLatinLyrics
                customVoiceForPart={Voice.sinsy}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.queryByText(/aren’t in English letters/)).toBeNull();
    });

    // openspec/changes/oddvoices-other-scripts task 4.2.
    const HEBREW_USCORE = "voice he\nnote 960 לָה 69 0 0 0 0 0";
    const SOPRANO = { partIdx: 0, partName: "Soprano", voice: 1, chordLevel: 1, largestChordLvl: 1, numVoices: 1 };

    it("says an oddvoices voice sings non-English words with English sounds", () => {
        render(
            <Part
                splitIndex={0}
                output={{ lyrics: "ah", events: [] }}
                splitParams={SOPRANO}
                hasNonLatinLyrics
                uscore={HEBREW_USCORE}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.getByText(/This voice sings this part’s words with English sounds/)).toBeTruthy();
        expect(screen.queryByText(/aren’t in English letters/)).toBeNull();
        // No other voice is suggested (keep-voice-every-language).
        expect(screen.queryByText(/Sinsy/)).toBeNull();
    });

    it("says the same of Spanish words, in Latin letters", () => {
        render(
            <Part
                splitIndex={0}
                output={{ lyrics: "can", events: [] }}
                splitParams={SOPRANO}
                uscore={"voice es\nnote 960 can 69 0 0 0 0 0"}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.getByText(/This voice sings this part’s words with English sounds/)).toBeTruthy();
    });

    it("says nothing about sounds for English words, or when Sinsy sings the part", () => {
        const { unmount } = render(
            <Part
                splitIndex={0}
                output={{ lyrics: "la", events: [] }}
                splitParams={SOPRANO}
                uscore={"voice en\nnote 960 la 69 0 0 0 0 0"}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.queryByText(/English sounds/)).toBeNull();
        unmount();
        render(
            <Part
                splitIndex={0}
                output={{ lyrics: "ah", events: [] }}
                splitParams={SOPRANO}
                uscore={HEBREW_USCORE}
                customVoiceForPart={Voice.sinsy}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.queryByText(/English sounds/)).toBeNull();
    });

    it("says when the words' pronunciation couldn't be loaded, with Retry", async () => {
        const onRetryPronunciation = vi.fn();
        render(
            <Part
                splitIndex={0}
                output={{ lyrics: "ah", events: [] }}
                splitParams={SOPRANO}
                uscore={HEBREW_USCORE}
                pronunciationFailed
                onRetryPronunciation={onRetryPronunciation}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.getByText(/couldn’t load how to pronounce this part’s words/)).toBeTruthy();
        expect(screen.queryByText(/English sounds/)).toBeNull();
        await userEvent.click(screen.getByRole("button", { name: "Retry pronunciation for Soprano" }));
        expect(onRetryPronunciation).toHaveBeenCalled();
    });

    it("shows why the part's audio could not be generated", () => {
        render(
            <Part
                splitIndex={0}
                output={{ lyrics: "la", events: [] }}
                splitParams={{
                    partIdx: 0,
                    partName: "Soprano",
                    voice: 1,
                    chordLevel: 1,
                    largestChordLvl: 1,
                    numVoices: 1,
                }}
                generationError={{ voice: Voice.cicada, voiceInUse: Voice.air, message: "Invalid magic word" }}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        expect(screen.getByRole("alert").textContent).toBe(
            "Couldn't sing this part with the “cicada” voice (Invalid magic word). It still uses “air”."
        );
        // No audio and an error: not "generating".
        expect(screen.queryByText("Generating audio output...")).toBeNull();
    });

    it("is a region named by its part, with the part name as its only heading (level 2)", () => {
        render(
            <Part
                splitIndex={1}
                output={{ lyrics: "la", events: [] }}
                splitParams={{
                    partIdx: 1,
                    partName: "Alto",
                    voice: 1,
                    chordLevel: 1,
                    largestChordLvl: 1,
                    numVoices: 1,
                }}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
            />
        );
        const region = screen.getByRole("region", { name: "Alto" });
        expect(region).toHaveAttribute("id", "part-1");
        // The target of "Skip to parts", but not a Tab stop of its own.
        expect(region).toHaveAttribute("tabindex", "-1");
        const headings = within(region).getAllByRole("heading");
        expect(headings).toHaveLength(1);
        expect(headings[0]).toHaveTextContent("Alto");
        expect(headings[0].tagName).toBe("H2");
    });

    describe("card states (spec: part-cards)", () => {
        const splitParams = { partIdx: 2, partName: "Bass", voice: 1, chordLevel: 1, largestChordLvl: 1, numVoices: 1 };
        const card = (props: Partial<React.ComponentProps<typeof Part>> = {}) => (
            <Part
                splitIndex={2}
                output={{ lyrics: "la", events: [] }}
                splitParams={splitParams}
                lyricsEvents={[]}
                setOddVoiceOutputs={vi.fn()}
                setCustomVoicePerPart={vi.fn()}
                {...props}
            />
        );
        beforeEach(() => {
            // The download links make object URLs, which jsdom lacks.
            URL.createObjectURL = vi.fn(() => "blob:part");
            URL.revokeObjectURL = vi.fn();
        });
        const withEngine = () => {
            const engine = new PlaybackEngine<number>({ createContext: fakeContextFactory().create });
            const audio = [createToneWav(440, 1, 1000), createToneWav(330, 1, 1000), createToneWav(220, 1, 1000)];
            const wrapper = ({ children }: { children: React.ReactNode }) => (
                <PlaybackProvider engine={engine} audioOutputs={audio} scoreVersion={0}>
                    {children}
                </PlaybackProvider>
            );
            return { engine, wrapper, audio };
        };

        it("generating: says so in its status and its body; its mixer is present but unavailable (spec: Generating part)", () => {
            render(card());
            const region = screen.getByRole("region", { name: "Bass" });
            expect(within(region).getByText("Generating…")).toBeInTheDocument();
            expect(within(region).getByText("Generating audio…")).toBeInTheDocument();
            expect(within(region).getByRole("button", { name: "Mute Bass" })).toBeDisabled();
            expect(within(region).getByRole("button", { name: "Solo Bass" })).toBeDisabled();
            expect(within(region).getByRole("slider", { name: "Bass volume" })).toBeDisabled();
        });

        it("failed: shows the error and a Retry that requests the audio again (spec: Retry)", async () => {
            const onRetry = vi.fn();
            render(card({ generationError: { voice: Voice.air, message: "Failed to fetch voice air" }, onRetry }));
            const region = screen.getByRole("region", { name: "Bass" });
            expect(within(region).getByText("Failed")).toBeInTheDocument();
            expect(within(region).getByRole("alert")).toHaveTextContent("Couldn't sing this part");
            expect(within(region).queryByText("Generating audio…")).toBeNull();
            await userEvent.click(within(region).getByRole("button", { name: "Retry Bass" }));
            expect(onRetry).toHaveBeenCalledTimes(1);
        });

        it("ready: no status at its defaults, and the mixer state once muted, soloed or silenced", () => {
            const { engine, wrapper, audio } = withEngine();
            render(card({ audioOutput: audio[2] }), { wrapper });
            const region = screen.getByRole("region", { name: "Bass" });
            // The status chip (the Mute and Solo buttons also say "Mute" and "Solo").
            const chip = () => region.querySelector("[data-part-status]")?.textContent;
            expect(chip()).toBeUndefined();

            act(() => engine.setPartMix(0, { soloed: true }));
            expect(chip()).toBe("Silenced by solo");
            act(() => engine.setPartMix(2, { soloed: true }));
            expect(chip()).toBe("Solo");
            act(() => engine.setPartMix(2, { muted: true }));
            expect(chip()).toBe("Muted");
        });

        it("regenerating: keeps its controls and says it is regenerating", () => {
            const { wrapper, audio } = withEngine();
            render(card({ audioOutput: audio[2], regenerating: true }), { wrapper });
            const region = screen.getByRole("region", { name: "Bass" });
            expect(within(region).getByText("Regenerating…")).toBeInTheDocument();
            expect(within(region).getByRole("button", { name: "Mute Bass" })).toBeEnabled();
        });

        it("change voice: the card says it is regenerating and the voice control reads the new voice (spec: Change voice)", () => {
            const { wrapper, audio } = withEngine();
            render(card({ audioOutput: audio[2], regenerating: true, customVoiceForPart: Voice.quake }), { wrapper });
            const region = screen.getByRole("region", { name: "Bass" });
            expect(region.querySelector("[data-part-status]")).toHaveTextContent("Regenerating…");
            expect(within(region).getByRole("combobox", { name: "Voice for Bass" })).toHaveTextContent(/quake$/);
        });

        it("edit lyrics: the More menu opens the lyrics dialog; Save stores the new lyrics and returns focus to the menu (spec: Edit lyrics)", async () => {
            const { wrapper, audio } = withEngine();
            const setOddVoiceOutputs = vi.fn();
            render(card({ audioOutput: audio[2], setOddVoiceOutputs }), { wrapper });
            const region = screen.getByRole("region", { name: "Bass" });
            const more = within(region).getByRole("button", { name: "More actions for Bass" });
            await userEvent.click(more);
            await userEvent.click(screen.getByRole("menuitem", { name: "Edit lyrics" }));
            const dialog = await screen.findByRole("dialog", { name: "Edit lyrics: Bass" });
            const field = within(dialog).getByRole("textbox", { name: "Lyrics" });
            await userEvent.clear(field);
            await userEvent.type(field, "do re mi");
            await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

            expect(setOddVoiceOutputs).toHaveBeenCalledTimes(1);
            const update = setOddVoiceOutputs.mock.calls[0][0];
            const noteEvents = [
                { time: 0, eventSeconds: 1, frequency: 110, lyrics: " la", lyricsChanged: true, ...splitParams },
            ];
            const bass = { output: { lyrics: "la", events: [] }, splitParams, unparsedPartEvents: { noteEvents } };
            const before = [{}, {}, { ...bass, uscore: "voice en\nnote 960 la 45 0 0 0 0 0" }];
            const after = update(before);
            expect(after[2].output.lyrics).toBe("do re mi");
            // A part sung by Sinsy sings the edited words too (sinsy-wasm-engine F.8).
            expect(after[2].uscore).toBe("voice en\nnote 960 do 45 0 0 0 0 0");
            expect(bass.output.lyrics).toBe("la");
            await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
            await waitFor(() => expect(more).toHaveFocus());
        });

        it("edit lyrics in another language: a part Sinsy sings shows the score's own syllables, an oddvoices part its lyrics (sinsy-languages L.1)", async () => {
            const { wrapper, audio } = withEngine();
            const openLyrics = async () => {
                const region = screen.getByRole("region", { name: "Bass" });
                await userEvent.click(within(region).getByRole("button", { name: "More actions for Bass" }));
                await userEvent.click(screen.getByRole("menuitem", { name: "Edit lyrics" }));
                return screen.findByRole("dialog", { name: "Edit lyrics: Bass" });
            };
            const hebrew = { output: { lyrics: "", events: [] }, generatedLyrics: "", sinsyScoreLyrics: "שָׁ לוֹם" };

            const { unmount } = render(card({ ...hebrew, audioOutput: audio[2], customVoiceForPart: Voice.sinsy }), {
                wrapper,
            });
            let dialog = await openLyrics();
            expect(within(dialog).getByRole("textbox", { name: "Lyrics" })).toHaveValue("שָׁ לוֹם");
            unmount();

            render(card({ ...hebrew, audioOutput: audio[2], customVoiceForPart: Voice.air }), { wrapper });
            dialog = await openLyrics();
            expect(within(dialog).getByRole("textbox", { name: "Lyrics" })).toHaveValue("");
        });

        it("edit lyrics in another language: once edited, the dialog shows the edit and restores the score's syllables", async () => {
            const { wrapper, audio } = withEngine();
            const setOddVoiceOutputs = vi.fn();
            const props = {
                output: { lyrics: "בּוֹקֶר טוֹב", events: [] },
                generatedLyrics: "",
                sinsyScoreLyrics: "שָׁ לוֹם",
            };
            render(card({ ...props, audioOutput: audio[2], customVoiceForPart: Voice.sinsy, setOddVoiceOutputs }), {
                wrapper,
            });
            const region = screen.getByRole("region", { name: "Bass" });
            await userEvent.click(within(region).getByRole("button", { name: "More actions for Bass" }));
            await userEvent.click(screen.getByRole("menuitem", { name: "Edit lyrics" }));
            const dialog = await screen.findByRole("dialog", { name: "Edit lyrics: Bass" });
            expect(within(dialog).getByRole("textbox", { name: "Lyrics" })).toHaveValue("בּוֹקֶר טוֹב");
            await userEvent.click(within(dialog).getByRole("button", { name: "Restore generated lyrics" }));
            const confirm = await screen.findByRole("dialog", { name: "Restore the generated lyrics?" });
            await userEvent.click(within(confirm).getByRole("button", { name: "Restore" }));

            // Restoring gives the part back the oddvoices lyrics it was read with, and Sinsy the score's syllables.
            const noteEvents = [
                { time: 0, eventSeconds: 1, frequency: 110, lyrics: " שָׁ", lyricsChanged: true, ...splitParams },
            ];
            const bass = {
                ...props,
                splitParams,
                unparsedPartEvents: { noteEvents },
                lyricsLanguage: "he",
                uscore: "voice he\nnote 960 בּוֹקֶר 45 0 0 0 0 0",
            };
            const after = setOddVoiceOutputs.mock.calls[0][0]([{}, {}, bass]);
            expect(after[2].output.lyrics).toBe("");
            // The uscore sings "שָׁ" with its shin dot before the vowel, the order eSpeak reads (sinsy-languages L.6).
            expect(after[2].uscore).toBe("voice he\nnote 960 \u05E9\u05C1\u05B8 45 0 0 0 0 0");
        });

        it("edit lyrics, a word's language: a word tapped in the dialog is sung in the language picked (sinsy-languages 5.5)", async () => {
            const { wrapper, audio } = withEngine();
            const setOddVoiceOutputs = vi.fn();
            const noteEvents = [" sing", " can"].map((lyrics, i) => ({
                time: i,
                eventSeconds: 1,
                frequency: 110,
                lyrics,
                lyricsChanged: true,
                ...splitParams,
            }));
            const bass = {
                splitParams,
                unparsedPartEvents: { noteEvents },
                scoreLyricsContext: { script: "latin" },
                lyricsLanguage: "en",
                generatedLyrics: "sing can",
                output: { lyrics: "sing can", events: [] },
            } as unknown as ScorePart;
            render(
                card({
                    output: bass.output,
                    generatedLyrics: "sing can",
                    lyricsLanguage: "en",
                    lyricsWordsOf: (lyrics, chosen) => lyricsWords(bass, lyrics, chosen),
                    audioOutput: audio[2],
                    customVoiceForPart: Voice.sinsy,
                    setOddVoiceOutputs,
                }),
                { wrapper }
            );
            const region = screen.getByRole("region", { name: "Bass" });
            await userEvent.click(within(region).getByRole("button", { name: "More actions for Bass" }));
            await userEvent.click(screen.getByRole("menuitem", { name: "Edit lyrics" }));
            const dialog = await screen.findByRole("dialog", { name: "Edit lyrics: Bass" });
            await userEvent.click(within(dialog).getByRole("button", { name: "can: English (Great Britain)" }));
            const picker = await screen.findByRole("dialog", { name: "Language of “can”" });
            await userEvent.type(within(picker).getByRole("textbox", { name: "Search languages" }), "spanish");
            await userEvent.click(within(picker).getByRole("button", { name: "Spanish (Spain)" }));
            await waitFor(() => expect(picker).not.toBeInTheDocument());
            await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

            const after = setOddVoiceOutputs.mock.calls[0][0]([{}, {}, bass]);
            expect(after[2].wordLanguageOverrides).toEqual({ 1: "es" });
            expect(after[2].uscore).toBe("voice en\nnote 960 sing 45 0 0 0 0 0\nvoice es\nnote 960 can 45 0 0 0 0 0");
        });

        it("split part: the heading is the part name, with its voice and chord level as secondary text", () => {
            render(
                card({
                    splitParams: { ...splitParams, partName: "Soprano", numVoices: 2, voice: 2, largestChordLvl: 2 },
                })
            );
            const region = screen.getByRole("region", { name: "Soprano, voice 2, chord 1 of 2" });
            expect(within(region).getByRole("heading", { level: 2 })).toHaveTextContent(/^Soprano$/);
            expect(within(region).getByText("Voice 2 · chord 1 of 2")).toBeInTheDocument();
        });
    });
});
