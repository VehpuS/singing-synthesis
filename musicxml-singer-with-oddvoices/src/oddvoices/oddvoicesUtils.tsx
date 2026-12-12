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

export interface VoiceGroup {
    engine: VoiceEngine;
    /** The group's label in the Voice menu. */
    label: string;
    voices: Voice[];
}

/** The Voice menu's groups, one per engine, in order (openspec/changes/sinsy-wasm-engine, design Decision 6). */
export const voiceGroups: VoiceGroup[] = [
    { engine: "oddvoices", label: "oddvoices", voices: allVoices.filter((voice) => voiceEngine(voice) === "oddvoices") },
    { engine: "sinsy", label: "Sinsy", voices: [Voice.sinsy] },
];

/** Secondary text for a voice in the Voice menu, where it needs one. */
export const voiceDescriptions: Partial<Record<Voice, string>> = {
    [Voice.sinsy]: "English only · robotic · small download",
};
