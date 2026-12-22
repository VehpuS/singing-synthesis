import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useGenerateAudio } from "./useGenerateAudio";
import { Voice } from "../../oddvoices/oddvoicesUtils";
import type { SynthesisInput } from "../../oddvoices/synthesisClient";

const { sing, pronunciationFailed } = vi.hoisted(() => ({ sing: vi.fn(), pronunciationFailed: vi.fn() }));

vi.mock("../../oddvoices", () => ({
    DEFAULT_VOICE: "air",
    useOddVoicesApp: () => ({
        isLoadingApp: false,
        isLoadingVoice: false,
        voiceLoadingFailed: false,
        generateVoice: sing,
        pronunciationFailed,
    }),
}));

const INPUT_A: SynthesisInput = { oddVoiceJson: { lyrics: "la", events: [] }, uscore: "voice en\nnote 960 la 69 0 0 0 0 0" };
const AIR_AUDIO = new Uint8Array([1]);

describe("useGenerateAudio", () => {
    beforeEach(() => {
        sing.mockReset();
        pronunciationFailed.mockReset();
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
    });

    it("keeps a part's audio when another voice fails, and reports the failure", async () => {
        sing.mockImplementation((_: SynthesisInput, voice: Voice) =>
            voice === Voice.air ? Promise.resolve(AIR_AUDIO) : Promise.reject(new Error("Invalid magic word"))
        );
        const { result } = renderHook(() => useGenerateAudio());

        await act(() => result.current.generateAudioForPart(INPUT_A, 0, Voice.air));
        let outcome;
        await act(async () => {
            outcome = await result.current.generateAudioForPart(INPUT_A, 0, Voice.cicada);
        });

        const error = { voice: Voice.cicada, voiceInUse: Voice.air, message: "Invalid magic word" };
        expect(outcome).toEqual({ ok: false, error });
        expect(result.current.audioOutputs[0]).toBe(AIR_AUDIO);
        expect(result.current.partErrors[0]).toEqual(error);

        // Going back to the voice in use doesn't regenerate, and the error stays until something succeeds.
        await act(async () => {
            outcome = await result.current.generateAudioForPart(INPUT_A, 0, Voice.air);
        });
        expect(outcome).toEqual({ ok: "skipped" });
        expect(sing).toHaveBeenCalledTimes(2);
        expect(result.current.partErrors[0]).toEqual(error);

        // Asking for the failed voice again retries it.
        await act(() => result.current.generateAudioForPart(INPUT_A, 0, Voice.cicada));
        expect(sing).toHaveBeenCalledTimes(3);
    });

    it("sings a part again only when what its own engine reads changes (sinsy-languages 5.2)", async () => {
        sing.mockResolvedValue(AIR_AUDIO);
        const { result } = renderHook(() => useGenerateAudio());
        const spanish: SynthesisInput = { ...INPUT_A, uscore: INPUT_A.uscore.replace("voice en", "voice es") };

        const higher: SynthesisInput = { ...INPUT_A, uscore: INPUT_A.uscore.replace(" 69 ", " 71 ") };
        const american: SynthesisInput = { ...INPUT_A, uscore: INPUT_A.uscore.replace("voice en", "voice en-US") };

        await act(() => result.current.generateAudioForPart(INPUT_A, 0, Voice.air));
        for (const [input, why] of [
            [higher, "another uscore with the same syllables"],
            [american, "another English"],
        ] as const) {
            let outcome;
            await act(async () => {
                outcome = await result.current.generateAudioForPart(input, 0, Voice.air);
            });
            expect(outcome, `${why} leaves an oddvoices part as it is`).toEqual({ ok: "skipped" });
        }
        // oddvoices pronounces words in another language as that language does (oddvoices-other-scripts 4.1).
        await act(() => result.current.generateAudioForPart(spanish, 0, Voice.air));
        expect(sing).toHaveBeenCalledTimes(2);

        await act(() => result.current.generateAudioForPart(INPUT_A, 1, Voice.sinsy));
        await act(() => result.current.generateAudioForPart(spanish, 1, Voice.sinsy));
        expect(sing).toHaveBeenCalledTimes(4);
        expect(sing).toHaveBeenLastCalledWith(spanish, Voice.sinsy);
    });

    it("clears a part's error once it generates", async () => {
        sing.mockRejectedValueOnce(new Error("Failed to fetch voice air: 404 Not Found"));
        sing.mockResolvedValue(AIR_AUDIO);
        const { result } = renderHook(() => useGenerateAudio());

        await act(() => result.current.generateAudioForPart(INPUT_A, 0, Voice.air));
        expect(result.current.partErrors[0]).toEqual({
            voice: Voice.air,
            voiceInUse: undefined,
            message: "Failed to fetch voice air: 404 Not Found",
        });
        expect(result.current.audioOutputs[0]).toBeUndefined();

        await act(() => result.current.generateAudioForPart(INPUT_A, 0, Voice.air));
        expect(result.current.partErrors[0]).toBeUndefined();
        expect(result.current.audioOutputs[0]).toBe(AIR_AUDIO);
    });

    it("reports a part as regenerating while new audio is made for it, not on its first generation", async () => {
        const pending: Array<(audio: Uint8Array) => void> = [];
        sing.mockImplementation(() => new Promise<Uint8Array>((resolve) => pending.push(resolve)));
        const { result } = renderHook(() => useGenerateAudio());

        let first!: Promise<unknown>;
        act(() => {
            first = result.current.generateAudioForPart(INPUT_A, 0, Voice.air);
        });
        expect(result.current.regeneratingParts[0]).toBeFalsy(); // no audio yet: generating, not regenerating
        await act(async () => {
            pending[0](AIR_AUDIO);
            await first;
        });

        let second!: Promise<unknown>;
        act(() => {
            second = result.current.generateAudioForPart(INPUT_A, 0, Voice.cicada);
        });
        expect(result.current.regeneratingParts[0]).toBe(true);
        await act(async () => {
            pending[1](new Uint8Array([2]));
            await second;
        });
        expect(result.current.regeneratingParts[0]).toBe(false);
    });

    it("stops reporting a part as regenerating when its new voice fails", async () => {
        sing.mockResolvedValueOnce(AIR_AUDIO).mockRejectedValueOnce(new Error("Invalid magic word"));
        const { result } = renderHook(() => useGenerateAudio());

        await act(() => result.current.generateAudioForPart(INPUT_A, 0, Voice.air));
        await act(() => result.current.generateAudioForPart(INPUT_A, 0, Voice.cicada));

        expect(result.current.regeneratingParts[0]).toBe(false);
        expect(result.current.audioOutputs[0]).toBe(AIR_AUDIO);
    });

    it("retries a failed part: it shows it is generating again, then has its audio (spec: Retry)", async () => {
        const pending: Array<{ resolve: (audio: Uint8Array) => void; reject: (error: Error) => void }> = [];
        sing.mockImplementation(() => new Promise<Uint8Array>((resolve, reject) => pending.push({ resolve, reject })));
        const { result } = renderHook(() => useGenerateAudio());

        let first!: Promise<unknown>;
        act(() => {
            first = result.current.generateAudioForPart(INPUT_A, 2, Voice.cicada);
        });
        await act(async () => {
            pending[0].reject(new Error("Failed to fetch voice cicada: 404 Not Found"));
            await first;
        });
        expect(result.current.partErrors[2]?.message).toBe("Failed to fetch voice cicada: 404 Not Found");

        let retry!: Promise<unknown>;
        act(() => {
            retry = result.current.retryPart(2);
        });
        // Generating again: the same input was sent, and the error is gone while it runs.
        expect(sing).toHaveBeenCalledTimes(2);
        expect(sing).toHaveBeenLastCalledWith(INPUT_A, Voice.cicada);
        expect(result.current.partErrors[2]).toBeUndefined();
        expect(result.current.audioOutputs[2]).toBeUndefined();

        const audio = new Uint8Array([3]);
        await act(async () => {
            pending[1].resolve(audio);
            expect(await retry).toEqual({ ok: true });
        });
        expect(result.current.audioOutputs[2]).toBe(audio);
        expect(result.current.partErrors[2]).toBeUndefined();

        // Nothing left to retry.
        await act(async () => {
            expect(await result.current.retryPart(2)).toEqual({ ok: "skipped" });
        });
        expect(sing).toHaveBeenCalledTimes(2);
    });

    it("ignores a failure that a newer request superseded: no error, nothing to retry", async () => {
        const pending: Array<{ resolve: (audio: Uint8Array) => void; reject: (error: Error) => void }> = [];
        sing.mockImplementation(() => new Promise<Uint8Array>((resolve, reject) => pending.push({ resolve, reject })));
        const { result } = renderHook(() => useGenerateAudio());

        let stale!: Promise<unknown>;
        let latest!: Promise<unknown>;
        act(() => {
            stale = result.current.generateAudioForPart(INPUT_A, 0, Voice.cicada);
        });
        act(() => {
            latest = result.current.generateAudioForPart(INPUT_A, 0, Voice.air);
        });
        await act(async () => {
            pending[0].reject(new Error("Invalid magic word"));
            expect(await stale).toEqual({ ok: "skipped" });
        });
        expect(result.current.partErrors[0]).toBeUndefined();
        await act(async () => {
            expect(await result.current.retryPart(0)).toEqual({ ok: "skipped" });
        });
        expect(sing).toHaveBeenCalledTimes(2);

        await act(async () => {
            pending[1].resolve(AIR_AUDIO);
            await latest;
        });
        expect(result.current.audioOutputs[0]).toBe(AIR_AUDIO);
        expect(result.current.partErrors[0]).toBeUndefined();
    });

    it("clears a part's error when it is asked for something new, before that finishes", async () => {
        const pending: Array<(audio: Uint8Array) => void> = [];
        sing.mockRejectedValueOnce(new Error("Invalid magic word"));
        const { result } = renderHook(() => useGenerateAudio());
        await act(() => result.current.generateAudioForPart(INPUT_A, 0, Voice.cicada));
        expect(result.current.partErrors[0]).toBeDefined();

        sing.mockImplementation(() => new Promise<Uint8Array>((resolve) => pending.push(resolve)));
        let next!: Promise<unknown>;
        act(() => {
            next = result.current.generateAudioForPart(INPUT_A, 0, Voice.air);
        });
        expect(result.current.partErrors[0]).toBeUndefined();
        await act(async () => {
            pending[0](AIR_AUDIO);
            await next;
        });
    });

    it("asks again when only the part's Sinsy input changes", async () => {
        sing.mockResolvedValue(AIR_AUDIO);
        const { result } = renderHook(() => useGenerateAudio());

        await act(() => result.current.generateAudioForPart(INPUT_A, 0, Voice.sinsy));
        await act(() => result.current.generateAudioForPart({ ...INPUT_A }, 0, Voice.sinsy));
        expect(sing).toHaveBeenCalledTimes(1);

        const higher: SynthesisInput = { ...INPUT_A, uscore: "voice en\nnote 960 la 71 0 0 0 0 0" };
        await act(() => result.current.generateAudioForPart(higher, 0, Voice.sinsy));
        expect(sing).toHaveBeenCalledTimes(2);
        expect(sing).toHaveBeenLastCalledWith(higher, Voice.sinsy);
    });

    it("reports a part sung without its words' pronunciation, and sings it again on Retry (oddvoices-other-scripts 4.2)", async () => {
        sing.mockResolvedValue(AIR_AUDIO);
        pronunciationFailed.mockReturnValue(true);
        const { result } = renderHook(() => useGenerateAudio());
        await act(() => result.current.generateAudioForPart(INPUT_A, 0, Voice.air));
        expect(result.current.pronunciationFailures[0]).toBe(true);

        pronunciationFailed.mockReturnValue(false);
        await act(() => result.current.retryPronunciation(0));
        expect(sing).toHaveBeenCalledTimes(2);
        expect(sing).toHaveBeenLastCalledWith(INPUT_A, Voice.air);
        expect(result.current.pronunciationFailures[0]).toBe(false);

        let outcome;
        await act(async () => {
            outcome = await result.current.retryPronunciation(0);
        });
        expect(outcome, "nothing to retry once the words are pronounced").toEqual({ ok: "skipped" });
    });
});
