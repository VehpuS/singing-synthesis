// How the agent tools read and choose the languages a score is sung in (openspec/changes/align-lyrics-languages, task
// 2.4), by the same rules as the page's "Lyrics languages".

import { type ScorePart, type ScoreVerses, partRef, verseNumbers, wordsOfPart } from "../components/App/readScore";
import { type ScoreNames, partsLabel, placeLabel } from "../components/LyricsLanguages/wording";
import { wordsOfChange, writtenWords } from "../components/LyricsLanguages/selection";
import {
    type LyricsLanguages,
    type PartRef,
    type ScoreShape,
    type Target,
    choose,
    clearChoices,
    isForPart,
} from "../lyricsLanguages";
import { resolveLanguage } from "./resolve";

/** A change as get_score lists it: its language, and where it is as the page says it. */
export interface ToolLanguageChange {
    language: string;
    where: string;
    parts: string;
    verse?: number;
}

/** `scoreVerses` are how the score's verses can be sung, where it has several: those not sung now count too. */
export const scoreShape = (parts: readonly ScorePart[], scoreVerses?: Pick<ScoreVerses, "choices">): ScoreShape => ({
    parts: parts.map((part) => partRef(part.splitParams)),
    verses: [
        ...new Set([
            ...parts.flatMap((part) => wordsOfPart(part).map(({ verse }) => verse)),
            ...verseNumbers(scoreVerses),
        ]),
    ].sort((a, b) => a - b),
});

/** The language chosen for the whole of a part, if one was. */
export const languageOfPart = ({ changes }: LyricsLanguages, ref: PartRef): string | undefined =>
    changes.filter(
        ({ place, parts, verse }) => place.kind === "part" && verse === undefined && parts && isForPart(parts, ref)
    )[0]?.language;

/** "auto" (or, for a part, "score") takes a choice away; anything else is a language, or an error that says so. */
export const wantedLanguage = (wanted: string): string | undefined =>
    ["auto", "score"].includes(
        String(wanted ?? "")
            .trim()
            .toLowerCase()
    )
        ? undefined
        : resolveLanguage(wanted);

/** The languages with a target sung in another one, or with what was chosen for it taken away. */
export const withLanguage = (
    languages: LyricsLanguages,
    target: Target,
    language: string | undefined,
    shape: ScoreShape
): LyricsLanguages =>
    language === undefined ? clearChoices(languages, target, shape, true) : choose(languages, target, language, shape);

export const listedChanges = (
    { changes }: LyricsLanguages,
    parts: readonly ScorePart[],
    names: ScoreNames
): ToolLanguageChange[] => {
    if (!changes.length) return [];
    const words = parts.map((part) => writtenWords(wordsOfPart(part)));
    return changes.map((change) => ({
        language: change.language,
        where: placeLabel(change, names.bars, wordsOfChange(change, parts, words)),
        parts: partsLabel(change, names),
        ...(change.verse === undefined ? {} : { verse: change.verse }),
    }));
};
