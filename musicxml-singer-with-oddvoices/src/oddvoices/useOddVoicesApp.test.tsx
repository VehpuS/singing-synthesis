import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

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

    it("finishes loading once the client is ready", async () => {
        const { result } = renderHook(() => useOddVoicesApp());
        clients[0].resolveAll();
        await waitFor(() => expect(result.current.isLoadingApp).toBe(false));
    });
});
