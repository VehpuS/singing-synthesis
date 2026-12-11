import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useGenerateAudio } from "./useGenerateAudio";
import { Voice } from "../../oddvoices/oddvoicesUtils";
import { OddVoiceJSON } from "../../oddVoiceJSON/oddVoiceHelpers";

const { sing } = vi.hoisted(() => ({ sing: vi.fn() }));

vi.mock("../../oddvoices", () => ({
    DEFAULT_VOICE: "air",
    useOddVoicesApp: () => ({
        isLoadingApp: false,
        isLoadingVoice: false,
        voiceLoadingFailed: false,
        generateVoiceFromOddVoiceJson: sing,
    }),
}));

const JSON_A: OddVoiceJSON = { lyrics: "la", events: [] };
const AIR_AUDIO = new Uint8Array([1]);

describe("useGenerateAudio", () => {
    beforeEach(() => {
        sing.mockReset();
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
    });

    it("keeps a part's audio when another voice fails, and reports the failure", async () => {
        sing.mockImplementation((_: OddVoiceJSON, voice: Voice) =>
            voice === Voice.air ? Promise.resolve(AIR_AUDIO) : Promise.reject(new Error("Invalid magic word"))
        );
        const { result } = renderHook(() => useGenerateAudio());

        await act(() => result.current.generateAudioForPart(JSON_A, 0, Voice.air));
        let outcome;
        await act(async () => {
            outcome = await result.current.generateAudioForPart(JSON_A, 0, Voice.cicada);
        });

        const error = { voice: Voice.cicada, voiceInUse: Voice.air, message: "Invalid magic word" };
        expect(outcome).toEqual({ ok: false, error });
        expect(result.current.audioOutputs[0]).toBe(AIR_AUDIO);
        expect(result.current.partErrors[0]).toEqual(error);

        // Going back to the voice in use doesn't regenerate, and the error stays until something succeeds.
        await act(async () => {
            outcome = await result.current.generateAudioForPart(JSON_A, 0, Voice.air);
        });
        expect(outcome).toEqual({ ok: "skipped" });
        expect(sing).toHaveBeenCalledTimes(2);
        expect(result.current.partErrors[0]).toEqual(error);

        // Asking for the failed voice again retries it.
        await act(() => result.current.generateAudioForPart(JSON_A, 0, Voice.cicada));
        expect(sing).toHaveBeenCalledTimes(3);
    });

    it("clears a part's error once it generates", async () => {
        sing.mockRejectedValueOnce(new Error("Failed to fetch voice air: 404 Not Found"));
        sing.mockResolvedValue(AIR_AUDIO);
        const { result } = renderHook(() => useGenerateAudio());

        await act(() => result.current.generateAudioForPart(JSON_A, 0, Voice.air));
        expect(result.current.partErrors[0]).toEqual({
            voice: Voice.air,
            voiceInUse: undefined,
            message: "Failed to fetch voice air: 404 Not Found",
        });
        expect(result.current.audioOutputs[0]).toBeUndefined();

        await act(() => result.current.generateAudioForPart(JSON_A, 0, Voice.air));
        expect(result.current.partErrors[0]).toBeUndefined();
        expect(result.current.audioOutputs[0]).toBe(AIR_AUDIO);
    });
});
