// Messages exchanged between OddVoicesClient (main thread) and oddvoices.worker.ts.

import type { LyricNote } from "../oddVoiceJSON/lyricNotes";

export type WorkerRequest =
    | { id: number; type: "init" }
    | { id: number; type: "loadVoice"; voice: string; voiceUrl: string }
    | { id: number; type: "sing"; voice: string; voiceUrl: string; json: string; lyricNotes?: readonly LyricNote[] };

export type WorkerResponse = { id: number; ok: true; wav?: ArrayBuffer } | { id: number; ok: false; error: string };
