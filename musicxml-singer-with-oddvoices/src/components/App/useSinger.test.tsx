import fs from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

import { Voice } from "../../oddvoices/oddvoicesUtils";
import { useSinger } from "./useSinger";

// Synthesis is replaced: these tests check which voice each part asks for.
const generateAudioForPart = vi.fn(async () => ({ ok: true }) as const);
vi.mock("./useGenerateAudio", () => ({
    useGenerateAudio: () => ({
        audioOutputs: [],
        regeneratingParts: [],
        partErrors: [],
        isLoadingApp: false,
        appLoadFailed: false,
        retryApp: vi.fn(),
        isLoadingVoice: false,
        voiceLoadingFailed: false,
        failedVoices: [],
        retryFailedVoices: vi.fn(),
        resetAudioOutputs: vi.fn(),
        generateAudioForPart,
        retryPart: vi.fn(),
    }),
}));

const sample = (file: string) => fs.readFileSync(resolve(__dirname, "../../../public/samples", file), "utf8");
const voicesAskedFor = () => generateAudioForPart.mock.calls.map((call) => (call as unknown[])[2]);

describe("useSinger loadScore", () => {
    it("starts every part of a language demo on Sinsy, in the score's language", async () => {
        generateAudioForPart.mockClear();
        const { result } = renderHook(() => useSinger());
        act(() => {
            result.current.loadScore("language-he.musicxml", sample("language-he.musicxml"), { voice: Voice.sinsy });
        });
        await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(1));
        expect(result.current.customVoicePerPart).toEqual([Voice.sinsy]);
        expect(result.current.scoreLanguage?.language).toBe("he");
        await waitFor(() => expect(generateAudioForPart).toHaveBeenCalled());
        // Never sung by oddvoices first: Sinsy is the first and only voice asked for.
        expect(voicesAskedFor()).toEqual([Voice.sinsy]);
    });

    it("keeps the default voice for a score loaded without one", async () => {
        generateAudioForPart.mockClear();
        const { result } = renderHook(() => useSinger());
        act(() => {
            result.current.loadScore("satb-short.musicxml", sample("satb-short.musicxml"));
        });
        await waitFor(() => expect(result.current.oddVoiceOutputs).toHaveLength(4));
        await waitFor(() => expect(generateAudioForPart).toHaveBeenCalledTimes(4));
        expect(voicesAskedFor()).toEqual([Voice.air, Voice.air, Voice.air, Voice.air]);
    });
});
