// What is selected in the "Lyrics languages" dialog, and what a language picked for it is for.

import {
    type LanguageChange,
    type Place,
    type ScorePosition,
    comparePositions,
    isForPart,
} from "../../lyricsLanguages";
import { type LyricsWord, type ScorePart, partRef } from "../App/readScore";

/** Bars or words, from one to another. */
export interface Selection {
    kind: "bars" | "words";
    from: ScorePosition;
    to: ScorePosition;
    /** Selected by one press: the next takes in everything between. */
    isOpen: boolean;
}

const barStart = (bar: number): ScorePosition => ({ bar, at: 0 });

/** The selection after a bar's number or a word is pressed, as in a date picker: a first press, then the other end. */
export const pressed = (selection: Selection | undefined, kind: Selection["kind"], at: ScorePosition) => {
    if (selection?.kind !== kind || !selection.isOpen) return selectionAt(kind, at);
    // The one selected thing pressed again.
    if (comparePositions(selection.from, at) === 0) return undefined;
    return { ...extended(selection, at), isOpen: false };
};

export const selectionAt = (kind: Selection["kind"], at: ScorePosition): Selection => ({
    kind,
    from: at,
    to: at,
    isOpen: true,
});

/** The selection stretched to take in another place, from the end that is farther from it. */
export const extended = (selection: Selection, at: ScorePosition): Selection =>
    comparePositions(at, selection.from) < 0 ? { ...selection, from: at } : { ...selection, to: at };

export const selectionOfBars = (from: number, to: number): Selection => ({
    kind: "bars",
    from: barStart(from),
    to: barStart(to),
    isOpen: false,
});

export const isBarSelected = (selection: Selection | undefined, bar: number): boolean =>
    selection?.kind === "bars" && selection.from.bar <= bar && bar <= selection.to.bar;

export const isWordSelected = (selection: Selection | undefined, { from }: Pick<LyricsWord, "from">): boolean =>
    selection?.kind === "bars"
        ? isBarSelected(selection, from.bar)
        : Boolean(
              selection && comparePositions(selection.from, from) <= 0 && comparePositions(from, selection.to) <= 0
          );

/** The selection as a place for a language; every bar of the score is a whole part. */
export const placeOf = ({ kind, from, to }: Selection, barCount: number): Place => {
    if (kind === "words") return { kind, from, to };
    return from.bar === 0 && to.bar >= barCount - 1 ? { kind: "part" } : { kind, from: from.bar, to: to.bar };
};

/** A change's place, selected. */
export const selectionOf = ({ place }: LanguageChange, barCount: number): Selection => {
    if (place.kind === "words") return { ...place, isOpen: false };
    return place.kind === "bars" ? selectionOfBars(place.from, place.to) : selectionOfBars(0, barCount - 1);
};

/** A part's words as the dialog lists them: each place and verse once, whatever is repeated, in the written order. */
export const writtenWords = (words: LyricsWord[]): LyricsWord[] => {
    const seen = new Set<string>();
    return words
        .filter(({ from, verse }) => {
            const key = `${from.bar} ${from.at} ${verse}`;
            return !seen.has(key) && seen.add(key);
        })
        .sort((a, b) => comparePositions(a.from, b.from));
};

const sameText = (a: LyricsWord, b: LyricsWord) => a.text.toLowerCase() === b.text.toLowerCase();

/** The parts that sing the selected words at the same places as the part they are selected in, that part included. */
export const partsWithSameWords = (
    parts: readonly ScorePart[],
    wordsByPart: ReadonlyArray<readonly LyricsWord[]>,
    selectedIn: number,
    selection: Selection,
    verse: number
): number[] => {
    const inPart = (i: number) =>
        wordsByPart[i].filter((word) => word.verse === verse && isWordSelected(selection, word));
    const wanted = inPart(selectedIn);
    return parts.flatMap((_, i) => {
        const words = i === selectedIn ? wanted : inPart(i);
        const same = words.length === wanted.length && words.every((word, n) => sameText(word, wanted[n]));
        return same && wanted.length ? [i] : [];
    });
};

/** The words a change is for, from the first part that sings them. */
export const wordsOfChange = (
    { place, parts: forParts, verse }: LanguageChange,
    parts: readonly ScorePart[],
    wordsByPart: ReadonlyArray<readonly LyricsWord[]>
): string[] => {
    if (place.kind !== "words") return [];
    const selection: Selection = { ...place, isOpen: false };
    for (const [i, words] of wordsByPart.entries()) {
        if (!isForPart(forParts, partRef(parts[i].splitParams))) continue;
        const found = words.filter(
            (word) => (verse === undefined || word.verse === verse) && isWordSelected(selection, word)
        );
        if (found.length) return found.filter((word) => word.verse === found[0].verse).map(({ text }) => text);
    }
    return [];
};
