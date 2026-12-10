import { filter } from "lodash";

export const voiceUrlPrefix = "voices/";

export enum Voice {
    air = "air",
    cicada = "cicada",
    quake = "quake",
}

export const allVoices = filter(Object.keys(Voice), (v) => isNaN(Number(v)));
