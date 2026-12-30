// How the "Lyrics languages" dialog names places and changes. The panel in MuseScore uses the same words
// (musescore-voices/addon).

import type { LanguageChange, LyricsLanguages, PartRef } from "../../lyricsLanguages";
import { isForPart } from "../../lyricsLanguages";
import { languageName } from "../LanguageDialog/languageNames";

const MOST_OFFERED = 5;

/** What the names of places and parts depend on in the open score. */
export interface ScoreNames {
    /** Each bar's printed number. */
    bars: readonly string[];
    /** Every part that is sung, with its name on the page. */
    parts: ReadonlyArray<{ ref: PartRef; label: string }>;
}

export const barsLabel = (from: number, to: number, bars: readonly string[]): string => {
    const number = (bar: number) => bars[bar] ?? String(bar + 1);
    return from === to ? `Bar ${number(from)}` : `Bars ${number(from)} to ${number(to)}`;
};

/** Words as they are quoted: without the hyphens between syllables or the punctuation around them. */
export const quotedWords = (words: readonly string[]): string =>
    `“${words.map((word) => word.replace(/-/g, "").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, "")).join(" ")}”`;

/** Where a change is: "Bars 5 to 6", or its words and their bar. `words` are the texts it is for. */
export const placeLabel = (
    { place }: Pick<LanguageChange, "place">,
    bars: readonly string[],
    words: string[] = []
): string => {
    if (place.kind === "part") return "Whole part";
    if (place.kind === "bars") return barsLabel(place.from, place.to, bars);
    const where = barsLabel(place.from.bar, place.to.bar, bars);
    // The words may be of a part or a verse that isn't sung now.
    return words.length ? `${quotedWords(words)}, ${where.toLowerCase()}` : `Words in ${where.toLowerCase()}`;
};

/** Whom a change is for: "All parts" or the names of its parts. */
export const partsLabel = ({ parts }: Pick<LanguageChange, "parts">, score: ScoreNames): string => {
    const named = score.parts.filter(({ ref }) => isForPart(parts, ref));
    return !parts || named.length === score.parts.length ? "All parts" : named.map(({ label }) => label).join(", ");
};

/** What a choice did: "Bars 5 to 6: German.", and whether smaller choices inside kept their own (`choicesInside`). */
export const chosenMessage = (name: string, language: string, inside: readonly LanguageChange[]): string => {
    const kept =
        inside.length === 1
            ? " One choice inside keeps its language."
            : inside.length
              ? ` ${inside.length} choices inside keep their languages.`
              : "";
    return `${name}: ${languageName(language)}.${kept}`;
};

/** The languages offered at once for a selection, before the whole list: those the song has already, a few at most. */
export const offeredLanguages = (
    { song, changes }: LyricsLanguages,
    wordLanguages: ReadonlyArray<string | undefined>,
    guessed: string
): string[] => {
    const all = [song.language, ...changes.map(({ language }) => language), ...wordLanguages, guessed];
    return [...new Set(all.filter((language): language is string => Boolean(language)))].slice(0, MOST_OFFERED);
};

/** The languages in a few words, for the page: "Spanish, with 2 changes". For a part, the changes that are for it. */
export const languagesSummary = ({ song, changes }: LyricsLanguages, ref?: PartRef): string => {
    const count = ref ? changes.filter(({ parts }) => isForPart(parts, ref)).length : changes.length;
    const name = languageName(song.language);
    return count ? `${name}, with ${count} ${count === 1 ? "change" : "changes"}` : name;
};
