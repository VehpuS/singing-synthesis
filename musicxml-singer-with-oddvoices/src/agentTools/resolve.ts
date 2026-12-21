// Turning what an agent passes (a part as the user named it, a language by name or code) into the app's own values,
// with errors that tell the agent what it can pass instead (openspec/changes/agent-access, design Decision 6).

import type { SplitParams } from "../oddVoiceJSON";
import { partLabels } from "../components/Part/partLabels";
import { LANGUAGE_CHOICES, filterLanguages, languageName } from "../components/LanguageDialog/languageNames";

/**
 * Each part's name for the tools: the label the page gives it ("Soprano", "Alto, voice 2"), with its number added
 * when two parts would otherwise share one, so every name is unique.
 */
export const partNames = (parts: ReadonlyArray<{ splitParams: SplitParams }>): string[] => {
    const labels = parts.map((part) => partLabels(part.splitParams).label);
    return labels.map((label, i) =>
        labels.indexOf(label) === labels.lastIndexOf(label) ? label : `${label} (${i + 1})`
    );
};

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

const listParts = (names: readonly string[]) => names.map((name) => `"${name}"`).join(", ");

/**
 * The index of the part an agent named: by its tool name, by its name in the score when no other part shares it, or
 * by its number from 1. Throws with the parts' names otherwise.
 */
export const resolvePart = (parts: ReadonlyArray<{ splitParams: SplitParams }>, wanted: string): number => {
    const names = partNames(parts);
    if (names.length === 0) throw new Error("No score is loaded. Load one with load_sample or load_musicxml first.");
    const query = fold(String(wanted ?? ""));
    const exact = names.findIndex((name) => fold(name) === query);
    if (exact >= 0) return exact;
    const byScoreName = parts.flatMap((part, i) => (fold(partLabels(part.splitParams).name) === query ? [i] : []));
    if (byScoreName.length === 1) return byScoreName[0];
    if (byScoreName.length > 1) {
        throw new Error(
            `More than one part is called "${wanted}": ${listParts(byScoreName.map((i) => names[i]))}. Name one of them.`
        );
    }
    const number = /^(?:part\s*)?(\d+)$/.exec(query);
    if (number && Number(number[1]) >= 1 && Number(number[1]) <= names.length) return Number(number[1]) - 1;
    throw new Error(`The score has no part "${wanted}". Its parts are ${listParts(names)}.`);
};

/** A language Sinsy sings, from its code or name as the user said it ("he", "Hebrew", "hebrew"). Throws otherwise. */
export const resolveLanguage = (wanted: string): string => {
    const query = fold(String(wanted ?? ""));
    const byCode = LANGUAGE_CHOICES.find(({ language }) => language.toLowerCase() === query);
    if (byCode) return byCode.language;
    const byName = LANGUAGE_CHOICES.filter(({ name }) => fold(name) === query);
    if (byName.length === 1) return byName[0].language;
    const matches = query ? filterLanguages(query) : [];
    if (matches.length === 1) return matches[0].language;
    // "Spanish" or "English": the language whose name starts so and whose code has no region or writing.
    const main = matches.filter(({ language, name }) => fold(name).startsWith(query) && !language.includes("-"));
    if (main.length === 1) return main[0].language;
    if (matches.length > 1) {
        const shown = matches.slice(0, 8).map(({ language, name }) => `${name} (${language})`);
        throw new Error(
            `"${wanted}" fits more than one language: ${shown.join(", ")}${matches.length > 8 ? ", …" : ""}. ` +
                "Pass its code."
        );
    }
    throw new Error(`Sinsy doesn't sing "${wanted}". Pass a language code such as "es" or a name such as "Spanish".`);
};

export { languageName };
