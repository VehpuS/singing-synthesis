import { OddVoiceJSON } from "../oddVoiceJSON/oddVoiceHelpers";
import { Voice } from "./oddvoicesUtils";

/**
 * What the app needs from a synthesizer. Implemented by the real oddvoices worker client
 * (`oddvoicesClient.ts`) and, in `vite --mode e2e` builds, by the fake client used by the
 * browser tests (`fakeOddvoicesClient.ts`).
 */
export interface SynthesisClient {
    /** Resolves once the synthesizer is ready to sing. */
    init(): Promise<void>;
    /** Download and parse a voice ahead of time. Safe to call repeatedly. */
    loadVoice(voice: Voice): Promise<void>;
    /** Synthesize the given JSON with the voice. Resolves with WAV file bytes. */
    sing(oddVoiceJson: OddVoiceJSON, voice: Voice): Promise<Uint8Array>;
    /** Release the synthesizer; pending requests reject. */
    terminate(): void;
}
