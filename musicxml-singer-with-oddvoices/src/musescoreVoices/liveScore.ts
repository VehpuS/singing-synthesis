// The open score as the MuseScore add-on (musescore-voices/addon) writes it, unsaved changes included.

import { type BarNote, NO_MARKS, type PlayedBar, type PlayedScore } from "./playedScore";

/** What the add-on writes. Times in the music are in ticks, 480 to a quarter note. */
export interface LiveScore {
    name: string;
    bars: LiveBar[];
    /** Not those it leaves out, for drums, so each has its place among the score's parts. */
    parts: Array<{ name: string; index: number; lines: LiveNote[][] }>;
    /** The languages chosen for the lyrics, as the score keeps them (lyricsLanguages/saved.ts); empty without any. */
    languages?: string;
}

export interface LiveBar {
    length: number;
    /** Places in the bar with their times in MuseScore's playback (ms) and the tempo from there (quarters a second). */
    clock: Array<[at: number, ms: number, tempo: number]>;
    /** When the next bar starts, if it is the one played after this. */
    end?: number;
    forward?: boolean;
    /** How often the repeat that ends here is played. */
    times?: number;
    endingStart?: number[];
    endingStop?: boolean;
    signs?: Array<"segno" | "coda" | "toCoda" | "daCapo" | "dalSegno" | "fine">;
}

export type LiveNote = [
    bar: number,
    at: number,
    length: number,
    pitches: Array<[pitch: number, tiedOn: 0 | 1]>,
    staccato: 0 | 1,
    lyrics: Array<[verse: number, isHyphened: 0 | 1, text: string]>,
];

const TICKS = 480;

const readBar = (bar: LiveBar): PlayedBar => {
    const { clock, length, end, times } = bar;
    const start = clock[0]?.[1] ?? 0;
    const secondsAtTick = (tick: number): number => {
        const next = clock.findIndex(([at]) => at > tick);
        const last = clock[(next < 0 ? clock.length : next) - 1] ?? ([0, start, 2] as const);
        const [at, ms, tempo] = last;
        const [toAt, toMs] = next < 0 ? (end === undefined ? [] : [length, end]) : clock[next];
        // Between two known times MuseScore's clock runs evenly.
        if (toAt !== undefined && toMs !== undefined && toAt > at) {
            return (ms - start + ((toMs - ms) * (tick - at)) / (toAt - at)) / 1000;
        }
        return (ms - start) / 1000 + (tick - at) / TICKS / (tempo || 2);
    };
    return {
        marks: {
            ...NO_MARKS,
            forward: Boolean(bar.forward),
            ...(times ? { backward: { times } } : {}),
            ...(bar.endingStart ? { endingStart: bar.endingStart } : {}),
            endingStop: Boolean(bar.endingStop),
            ...Object.fromEntries((bar.signs ?? []).map((sign) => [sign, true])),
        },
        seconds: secondsAtTick(length),
        secondsAt: (at) => secondsAtTick(at * TICKS),
    };
};

const readNote = ([bar, at, length, pitches, staccato, lyrics]: LiveNote): BarNote => ({
    bar,
    at: at / TICKS,
    length: length / TICKS,
    pitches: pitches.map(([pitch, tiedOn]) => ({ pitch, tiedOn: tiedOn === 1 })),
    staccato: staccato === 1,
    lyrics: lyrics.map(([verse, isHyphened, text]) => ({ verse, text, isHyphened: isHyphened === 1 })),
});

export const readLiveScore = (json: string): PlayedScore => {
    const { name, bars, parts, languages } = JSON.parse(json) as LiveScore;
    return {
        name,
        bars: bars.map(readBar),
        languages,
        parts: parts.map((part) => ({ name: part.name, index: part.index, lines: part.lines.map((line) => line.map(readNote)) })),
    };
};
