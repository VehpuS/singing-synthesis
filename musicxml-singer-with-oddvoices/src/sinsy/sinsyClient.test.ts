import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SinsyClient } from "./sinsyClient";
import type { SinsyWorkerRequest, SinsyWorkerResponse } from "./workerProtocol";

// openspec/changes/sinsy-wasm-engine task 4.1: the client's side of the worker messages, with a stand-in Worker.

class FakeWorker {
    static last: FakeWorker;
    onmessage: ((event: MessageEvent<SinsyWorkerResponse>) => void) | null = null;
    onerror: ((event: ErrorEvent) => void) | null = null;
    posted: SinsyWorkerRequest[] = [];
    terminated = false;
    constructor(
        readonly url: URL,
        readonly options: WorkerOptions
    ) {
        FakeWorker.last = this;
    }
    postMessage(request: SinsyWorkerRequest) {
        this.posted.push(request);
    }
    terminate() {
        this.terminated = true;
    }
    respond(response: SinsyWorkerResponse) {
        this.onmessage?.({ data: response } as MessageEvent<SinsyWorkerResponse>);
    }
}

beforeEach(() => {
    vi.stubGlobal("Worker", FakeWorker);
});
afterEach(() => {
    vi.unstubAllGlobals();
});

describe("SinsyClient", () => {
    it("starts the Sinsy worker as an ES module worker", () => {
        new SinsyClient();
        expect(FakeWorker.last.url.pathname).toMatch(/sinsy\.worker\.ts$/);
        expect(FakeWorker.last.options).toEqual({ type: "module" });
    });

    it("sends a part's uscore and resolves with the WAV bytes the worker returns", async () => {
        const client = new SinsyClient();
        const worker = FakeWorker.last;
        const sung = client.sing("voice en\nnote 960 la 69 0 0 0 0 0");
        expect(worker.posted).toEqual([{ id: 0, type: "sing", uscore: "voice en\nnote 960 la 69 0 0 0 0 0" }]);
        worker.respond({ id: 0, ok: true, wav: new Uint8Array([1, 2, 3]).buffer });
        expect(await sung).toEqual(new Uint8Array([1, 2, 3]));
    });

    it("matches answers to requests by id", async () => {
        const client = new SinsyClient();
        const worker = FakeWorker.last;
        const ready = client.init();
        const sung = client.sing("voice en");
        worker.respond({ id: 1, ok: true, wav: new Uint8Array([7]).buffer });
        worker.respond({ id: 0, ok: true });
        await expect(ready).resolves.toBeUndefined();
        expect(await sung).toEqual(new Uint8Array([7]));
    });

    it("rejects with the worker's error, and when no audio comes back", async () => {
        const client = new SinsyClient();
        const worker = FakeWorker.last;
        const failed = client.sing("voice en");
        worker.respond({ id: 0, ok: false, error: "Sinsy could not sing this part (error 1)" });
        await expect(failed).rejects.toThrow("Sinsy could not sing this part (error 1)");

        const empty = client.sing("voice en");
        worker.respond({ id: 1, ok: true, wav: new ArrayBuffer(0) });
        await expect(empty).rejects.toThrow("No audio was generated");
    });

    it("rejects pending requests when the worker fails or is terminated", async () => {
        const client = new SinsyClient();
        const worker = FakeWorker.last;
        const crashed = client.sing("voice en");
        worker.onerror?.({ message: "out of memory" } as ErrorEvent);
        await expect(crashed).rejects.toThrow("Sinsy worker error: out of memory");

        const stopped = client.init();
        client.terminate();
        await expect(stopped).rejects.toThrow("Sinsy worker terminated");
        expect(worker.terminated).toBe(true);
    });

    it("asks the worker for pronunciations and resolves with them", async () => {
        const client = new SinsyClient();
        const worker = FakeWorker.last;
        const answer = client.phonemes("he", ["שָׁ", "לוֹם"]);
        expect(worker.posted).toEqual([{ id: 0, type: "phonemes", voice: "he", syllables: ["שָׁ", "לוֹם"] }]);
        worker.respond({ id: 0, ok: true, phonemes: ["ʃ|ˈa", "l|ˈo|m"] });
        await expect(answer).resolves.toEqual(["ʃ|ˈa", "l|ˈo|m"]);
    });

    it("rejects pronunciations with the worker's error", async () => {
        const client = new SinsyClient();
        const answer = client.phonemes("xx", ["la"]);
        FakeWorker.last.respond({ id: 0, ok: false, error: "Sinsy can't sing the language “xx”" });
        await expect(answer).rejects.toThrow("Sinsy can't sing the language");
    });
});
