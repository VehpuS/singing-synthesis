// Messages exchanged between SinsyClient (main thread) and sinsy.worker.ts.

export type SinsyWorkerRequest =
    | { id: number; type: "init" }
    | { id: number; type: "sing"; uscore: string }
    | { id: number; type: "phonemes"; voice: string; syllables: string[] };

export type SinsyWorkerResponse =
    | { id: number; ok: true; wav?: ArrayBuffer; phonemes?: string[] }
    | { id: number; ok: false; error: string };
