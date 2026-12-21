// The scores the empty state offers, as the agent docs list them (openspec/changes/agent-access, task 1.1). Kept
// apart from content.ts because it needs the app's modules, which vite.config.ts can't load.

import { CHOIR_SAMPLE, LANGUAGE_DEMOS, type SampleScore } from "../samples";
import type { Voice } from "../oddvoices/oddvoicesUtils";
import { SITE_URL } from "./content";

export interface Sample {
    /** Stable id: the file name without its extension. */
    id: string;
    label: string;
    /** The Sinsy language its lyrics are sung in, if not English. */
    language?: string;
    title?: string;
    voice: Voice;
    url: string;
}

const toSample = (sample: SampleScore): Sample => ({
    id: sample.file.replace(/\.[^.]+$/, ""),
    label: sample.label,
    ...(sample.language ? { language: sample.language } : {}),
    ...(sample.title ? { title: sample.title } : {}),
    voice: sample.voice,
    url: `${SITE_URL}samples/${sample.file}`,
});

/** The scores the empty state offers, in its order: the choir sample, then the language demos. */
export const SAMPLES: readonly Sample[] = [CHOIR_SAMPLE, ...LANGUAGE_DEMOS].map(toSample);
