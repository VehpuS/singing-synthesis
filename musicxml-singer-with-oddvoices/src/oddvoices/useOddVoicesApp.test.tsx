import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

import { useOddVoicesApp } from ".";

// A client whose init() and loadVoice() wait until resolved or terminated, like the real worker.
// Defined in vi.hoisted because vi.mock is hoisted above the module's other statements.
const { clients, FakeClient } = vi.hoisted(() => {
    const clients: Array<InstanceType<typeof FakeClient>> = [];
    class FakeClient {
        private pending: Array<{ resolve: () => void; reject: (e: Error) => void }> = [];
        constructor() {
            clients.push(this);
        }
        private wait() {
            return new Promise<void>((resolve, reject) => this.pending.push({ resolve, reject }));
        }
        init = () => this.wait();
        loadVoice = () => this.wait();
        sing = () => Promise.resolve(new Uint8Array());
        resolveAll() {
            this.pending.forEach(({ resolve }) => resolve());
            this.pending = [];
        }
        rejectAll(error: Error) {
            this.pending.forEach(({ reject }) => reject(error));
            this.pending = [];
        }
        terminate = () => this.rejectAll(new Error("OddVoices worker terminated"));
    }
    return { clients, FakeClient };
});

vi.mock("./oddvoicesClient", () => ({ OddVoicesClient: FakeClient }));

describe("useOddVoicesApp", () => {
    afterEach(() => {
        clients.length = 0;
        vi.restoreAllMocks();
    });

    it("does not report an error when it is unmounted while still initializing", async () => {
        const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { unmount } = renderHook(() => useOddVoicesApp());
        unmount();
        // Let the rejections from terminate() settle.
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(consoleError).not.toHaveBeenCalled();
    });

    it("still reports a real initialization failure", async () => {
        const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
        renderHook(() => useOddVoicesApp());
        clients[0].rejectAll(new Error("wasm failed"));
        await waitFor(() =>
            expect(consoleError).toHaveBeenCalledWith("Failed to initialize OddVoices", expect.any(Error))
        );
    });

    it("says when the singer failed to load, and starts a new one on retry (responsive F.3)", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { result } = renderHook(() => useOddVoicesApp());
        expect(result.current.appLoadFailed).toBe(false);
        act(() => clients[0].rejectAll(new Error("wasm failed")));
        await waitFor(() => expect(result.current.appLoadFailed).toBe(true));
        // Still not usable: uploads stay disabled until a retry succeeds.
        expect(result.current.isLoadingApp).toBe(true);

        act(() => result.current.retryApp());
        expect(result.current.appLoadFailed).toBe(false);
        expect(clients).toHaveLength(2);
        act(() => clients[1].resolveAll());
        await waitFor(() => expect(result.current.isLoadingApp).toBe(false));
        expect(result.current.appLoadFailed).toBe(false);
    });

    it("finishes loading once the client is ready", async () => {
        const { result } = renderHook(() => useOddVoicesApp());
        clients[0].resolveAll();
        await waitFor(() => expect(result.current.isLoadingApp).toBe(false));
    });

    it("lists a voice that failed to load, and loads the default voice again on retry", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { result } = renderHook(() => useOddVoicesApp());
        // init() and the default voice's load are both pending; fail them, then let init succeed on its own.
        act(() => clients[0].rejectAll(new Error("voice download failed")));
        await waitFor(() => expect(result.current.failedVoices).toEqual(["air"]));
        expect(result.current.voiceLoadingFailed).toBe(true);

        act(() => result.current.retryFailedVoices());
        expect(result.current.failedVoices).toEqual([]);
        expect(result.current.isLoadingVoice).toBe(true);
        act(() => clients[0].resolveAll());
        await waitFor(() => expect(result.current.isLoadingVoice).toBe(false));
        expect(result.current.voiceLoadingFailed).toBe(false);
    });
});
