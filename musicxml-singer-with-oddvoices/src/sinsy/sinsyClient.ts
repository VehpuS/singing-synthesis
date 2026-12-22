import type { SinsyEngineClient } from "../oddvoices/synthesisClient";
import type { SinsyWorkerRequest, SinsyWorkerResponse } from "./workerProtocol";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/**
 * Promise-based wrapper around the Sinsy web worker (openspec/changes/sinsy-wasm-engine, design Decision 4). The
 * worker starts when the client is made; the routing client (design Decision 5) makes it on first use of the voice.
 */
export class SinsyClient implements SinsyEngineClient {
    private worker: Worker;
    private nextId = 0;
    private pending = new Map<
        number,
        { resolve: (response: SinsyWorkerResponse) => void; reject: (e: Error) => void }
    >();

    constructor() {
        this.worker = new Worker(new URL("./sinsy.worker.ts", import.meta.url), { type: "module" });
        this.worker.onmessage = (event: MessageEvent<SinsyWorkerResponse>) => {
            const handlers = this.pending.get(event.data.id);
            this.pending.delete(event.data.id);
            handlers?.resolve(event.data);
        };
        this.worker.onerror = (event) => {
            this.rejectAll(new Error(`Sinsy worker error: ${event.message}`));
        };
    }

    private rejectAll(error: Error) {
        this.pending.forEach(({ reject }) => reject(error));
        this.pending.clear();
    }

    private async request(
        request: DistributiveOmit<SinsyWorkerRequest, "id">
    ): Promise<SinsyWorkerResponse & { ok: true }> {
        const id = this.nextId++;
        const response = await new Promise<SinsyWorkerResponse>((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
            this.worker.postMessage({ ...request, id } as SinsyWorkerRequest);
        });
        if (!response.ok) {
            throw new Error(response.error);
        }
        return response;
    }

    /** Resolves once the engine is downloaded and compiled. A failed init can be tried again. */
    async init(): Promise<void> {
        await this.request({ type: "init" });
    }

    /** Sings a part's uscore text. Resolves with WAV file bytes. */
    async sing(uscore: string): Promise<Uint8Array> {
        const response = await this.request({ type: "sing", uscore });
        if (!response.wav || response.wav.byteLength === 0) {
            throw new Error("No audio was generated");
        }
        return new Uint8Array(response.wav);
    }

    /** eSpeak's pronunciation of each syllable in the language `voice`, in IPA (sinsyEngine.ts, `phonemes`). */
    async phonemes(voice: string, syllables: readonly string[]): Promise<string[]> {
        const response = await this.request({ type: "phonemes", voice, syllables: [...syllables] });
        return response.phonemes ?? [];
    }

    terminate() {
        this.rejectAll(new Error("Sinsy worker terminated"));
        this.worker.terminate();
    }
}
