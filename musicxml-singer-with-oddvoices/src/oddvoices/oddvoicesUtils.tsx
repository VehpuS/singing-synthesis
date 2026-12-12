import { filter } from "lodash";

export const voiceUrlPrefix = "voices/";

export enum Voice {
    air = "air",
    cicada = "cicada",
    quake = "quake",
    /** Sung by the Sinsy engine, not oddvoices (openspec/changes/sinsy-wasm-engine, design Decision 5). */
    sinsy = "sinsy",
}

export type VoiceEngine = "oddvoices" | "sinsy";

/** Which engine sings a voice. */
export const voiceEngine = (voice: Voice): VoiceEngine => (voice === Voice.sinsy ? "sinsy" : "oddvoices");

export const allVoices = filter(Object.keys(Voice), (v) => isNaN(Number(v))) as Voice[];

/**
 * The voices the Voice menu lists. Sinsy joins it, in its own group, once the grouped menu is approved
 * (sinsy-wasm-engine tasks 1.1 and 5.1); until then nothing in the app picks it.
 */
export const menuVoices = allVoices.filter((voice) => voiceEngine(voice) === "oddvoices");
