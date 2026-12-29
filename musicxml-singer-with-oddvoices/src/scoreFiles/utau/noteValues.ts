import { TICKS_PER_WHOLE } from "./song";

/** A note or rest of one written value: a type, and a dot or a triplet when it has one. */
export interface Written {
    start: number;
    length: number;
    /** Absent for a length no written value has, a few ticks long. */
    type?: string;
    dotted?: boolean;
    triplet?: boolean;
}

const TYPES = ["whole", "half", "quarter", "eighth", "16th", "32nd", "64th"].map((type, i) => ({
    type,
    ticks: TICKS_PER_WHOLE / 2 ** i,
}));
const SIXTY_FOURTH = TICKS_PER_WHOLE / 64;
/** Places to cut a longer note, the strongest first: bars and beats, then the ticks triplets fall on. */
const CUTS = [...TYPES.map(({ ticks }) => ticks), 20, 10];

const isOnBeatGrid = (time: number) => time % SIXTY_FOURTH === 0;

/** The one written value for a note from `start` to `end` in its bar, when it has one that reads well there. */
const singleValue = (start: number, end: number): Written | undefined => {
    const length = end - start;
    if (isOnBeatGrid(start) && isOnBeatGrid(end)) {
        for (const { type, ticks } of TYPES) {
            // It may start off its own beat by half its value, as in an eighth followed by a quarter.
            if (start % (ticks / 2) === 0 && length === ticks) return { start, length, type };
            if (start % (ticks / 2) === 0 && length === ticks * 1.5 && ticks > SIXTY_FOURTH) {
                return { start, length, type, dotted: true };
            }
        }
        return undefined;
    }
    const value = [...TYPES, { type: "128th", ticks: SIXTY_FOURTH / 2 }].find(
        ({ ticks }) => length === (ticks * 2) / 3
    );
    if (!value) return undefined;
    // Three of them, or it and one of half its length, fill a space that starts on the beat grid.
    const half = length / 2;
    const fits = start % length === 0 || (start % half === 0 && start % (3 * half) <= half);
    return fits ? { start, length, type: value.type, triplet: true } : undefined;
};

/** A note or rest from `start` to `end`, counted from its bar's start, as the values that are tied to write it. */
export const noteValues = (start: number, end: number): Written[] => {
    const single = singleValue(start, end);
    if (single) return [single];
    for (const ticks of CUTS) {
        const cut = Math.ceil((end - ticks) / ticks) * ticks;
        if (cut > start && cut < end) return [...noteValues(start, cut), ...noteValues(cut, end)];
    }
    return [{ start, length: end - start }];
};
