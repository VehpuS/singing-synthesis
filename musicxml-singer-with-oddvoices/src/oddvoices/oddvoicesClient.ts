import { OddVoiceJSON } from "../oddVoiceJSON/oddVoiceHelpers";
import type { LyricNote } from "../oddVoiceJSON/lyricNotes";
import { Voice, voiceUrlPrefix } from "./oddvoicesUtils";
import type { WorkerRequest, WorkerResponse } from "./workerProtocol";
import type { OddVoicesEngineClient } from "./synthesisClient";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** Promise-based wrapper around the oddvoices web worker. Requests are processed in order. */
export class OddVoicesClient implements OddVoicesEngineClient {
    private worker: Worker;
    private nextId = 0;
    private pending = new Map<number, { resolve: (response: WorkerResponse) => void; reject: (e: Error) => void }>();

    constructor() {
        this.worker = new Worker(new URL("./oddvoices.worker.ts", import.meta.url), { type: "module" });
        this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
            const handlers = this.pending.get(event.data.id);
            this.pending.delete(event.data.id);
            handlers?.resolve(event.data);
        };
        this.worker.onerror = (event) => {
            const error = new Error(`OddVoices worker error: ${event.message}`);
            this.pending.forEach(({ reject }) => reject(error));
            this.pending.clear();
        };
    }

    private async request(request: DistributiveOmit<WorkerRequest, "id">): Promise<WorkerResponse & { ok: true }> {
        const id = this.nextId++;
        const response = await new Promise<WorkerResponse>((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
            this.worker.postMessage({ ...request, id } as WorkerRequest);
        });
        if (!response.ok) {
            throw new Error(response.error);
        }
        return response;
    }

    private static voiceUrl(voice: Voice) {
        // Resolve against the page (not the worker script) so the app's base path is respected.
        return new URL(`${voiceUrlPrefix}${voice}.voice`, document.baseURI).href;
    }

    /** Resolves once the WebAssembly module and pronunciation dictionary are ready. */
    async init(): Promise<void> {
        await this.request({ type: "init" });
    }

    /** Download and parse a voice ahead of time. Safe to call repeatedly. */
    async loadVoice(voice: Voice): Promise<void> {
        await this.request({ type: "loadVoice", voice, voiceUrl: OddVoicesClient.voiceUrl(voice) });
    }

    /** Synthesize the given JSON, loading the voice first if needed. Resolves with WAV file bytes. */
    async sing(
        oddVoiceJson: OddVoiceJSON,
        voice: Voice,
        lyricNotes?: readonly LyricNote[]
    ): Promise<Uint8Array> {
        const response = await this.request({
            type: "sing",
            voice,
            voiceUrl: OddVoicesClient.voiceUrl(voice),
            json: JSON.stringify(oddVoiceJson),
            lyricNotes,
        });
        if (!response.wav || response.wav.byteLength === 0) {
            throw new Error("No audio was generated");
        }
        return new Uint8Array(response.wav);
    }

    terminate() {
        const error = new Error("OddVoices worker terminated");
        this.pending.forEach(({ reject }) => reject(error));
        this.pending.clear();
        this.worker.terminate();
    }
}
