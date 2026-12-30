// Moves the languages along when bars are added to the score or taken out (openspec/changes/align-lyrics-languages,
// design Decision 4), for the MuseScore add-on that reads the open score: MuseScore keeps them as bar numbers, and tells
// an add-on nothing of what was edited.

import { moveBars, readSavedLanguages, savedLanguages } from "../lyricsLanguages/saved";

/** Moves that can be taken back, the latest last. */
const REMEMBERED = 50;

interface Move {
    from: string;
    to: string;
    before: string;
    after: string;
}

/** Where each bar of `before` is in `after`: what is the same at the start and at the end stays with its bars. */
export const newPlaces = (before: readonly string[], after: readonly string[]) => {
    const shorter = Math.min(before.length, after.length);
    let start = 0;
    while (start < shorter && before[start] === after[start]) start++;
    let end = 0;
    while (end < shorter - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
    return (bar: number): number | undefined => {
        if (bar < start) return bar;
        return bar >= before.length - end ? bar + after.length - before.length : undefined;
    };
};

export class BarMoves {
    private bars?: string[];
    private readonly moves: Move[] = [];

    /**
     * Looks at the score's bars, each as a text of what is in it, and gives the languages it should keep from now on,
     * or undefined where they stay.
     */
    follow(bars: string[], saved: string, partNames: readonly string[]): string | undefined {
        const before = this.bars;
        this.bars = bars;
        if (!before || before.length === bars.length) return undefined;
        const [from, to] = [before.join("\n"), bars.join("\n")];
        // MuseScore's Undo brings back bars, but not what was chosen for them.
        const undone = this.moves.filter((move) => move.to === from && move.from === to && move.after === saved).pop();
        let after = undone?.before;
        if (after === undefined) {
            const languages = readSavedLanguages(saved, partNames, "en");
            if (!languages) return undefined;
            after = savedLanguages(moveBars(languages, newPlaces(before, bars), before.length), partNames);
        }
        this.moves.push({ from, to, before: saved, after });
        if (this.moves.length > REMEMBERED) this.moves.shift();
        return after === saved ? undefined : after;
    }

    /** Another score is open. */
    forget(): void {
        this.bars = undefined;
        this.moves.length = 0;
    }
}
