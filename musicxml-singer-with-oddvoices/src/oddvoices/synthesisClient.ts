import { OddVoiceJSON } from "../oddVoiceJSON/oddVoiceHelpers";
import type { LyricNote } from "../oddVoiceJSON/lyricNotes";
import { Voice } from "./oddvoicesUtils";

/** A part's input for every engine, both made when the score is read (`readScore`). */
export interface SynthesisInput {
    /** What oddvoices sings. */
    oddVoiceJson: OddVoiceJSON;
    /**
     * Its notes that start a syllable, so oddvoices sings one on each (openspec/changes/oddvoices-words-on-time). Without
     * them it sings the lyrics as it reads them.
     */
    lyricNotes?: readonly LyricNote[];
    /** What Sinsy sings (`generateUscoreForSplit`). */
    uscore: string;
}

/**
 * What the app needs from a synthesizer: `createRoutingClient` (`routingClient.ts`), which sends each voice to its
 * engine (openspec/changes/sinsy-wasm-engine, design Decision 5).
 */
export interface SynthesisClient {
    /** Resolves once the default engine is ready to sing. */
    init(): Promise<void>;
    /** Get a voice ready ahead of time (for Sinsy, start its engine). Safe to call repeatedly. */
    loadVoice(voice: Voice): Promise<void>;
    /** Synthesize a part with the voice. Resolves with WAV file bytes. */
    sing(input: SynthesisInput, voice: Voice): Promise<Uint8Array>;
    /**
     * Whether the latest oddvoices sing of this input couldn't get its non-English words' pronunciation, so it sang
     * them as written instead (openspec/changes/oddvoices-other-scripts, design Decision 4).
     */
    pronunciationFailed(input: SynthesisInput): boolean;
    /** Release every engine; pending requests reject. */
    terminate(): void;
}

/**
 * The oddvoices engine. Implemented by the worker client (`oddvoicesClient.ts`) and, in `vite --mode e2e` builds, by
 * the fake client used by the browser tests (`fakeOddvoicesClient.ts`).
 */
export interface OddVoicesEngineClient {
    init(): Promise<void>;
    loadVoice(voice: Voice): Promise<void>;
    sing(oddVoiceJson: OddVoiceJSON, voice: Voice, lyricNotes?: readonly LyricNote[]): Promise<Uint8Array>;
    terminate(): void;
}

/**
 * The Sinsy engine, which has one voice. Implemented by the worker client (`src/sinsy/sinsyClient.ts`) and, in
 * `vite --mode e2e` builds, by the fake client (`src/sinsy/fakeSinsyClient.ts`).
 */
export interface SinsyEngineClient {
    /** Resolves once the engine is downloaded and compiled. */
    init(): Promise<void>;
    sing(uscore: string): Promise<Uint8Array>;
    /**
     * eSpeak's pronunciation of each syllable in the language `voice` (a uscore `voice` name), in IPA with "|" between
     * phonemes, for the oddvoices voices (openspec/changes/oddvoices-other-scripts). Downloads the engine and the
     * language's dictionary as singing does.
     */
    phonemes(voice: string, syllables: readonly string[]): Promise<string[]>;
    terminate(): void;
}
