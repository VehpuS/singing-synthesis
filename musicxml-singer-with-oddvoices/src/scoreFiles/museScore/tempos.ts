/*
 * Based on MuseScore Studio's own readers (src/engraving/rw/read302 to read460), Copyright (C) 2021 MuseScore Limited
 * and others, under the GNU General Public License version 3, as this file is.
 */

import { compare } from "./fraction";
import { before, type Place, type Shared } from "./reading";
import type { Mark } from "./score";
import { readTempoText } from "./text";

/** MuseScore's tempo when a score has no mark. */
const DEFAULT_BPM = 120;

export interface TempoMark {
    place: Place;
    type?: string;
    follows: boolean;
    bpm: number;
    hidden: boolean;
    text: Element | undefined;
}

/**
 * Puts the tempo marks in their bars. "A tempo" and "Tempo I" marks that follow their text go back to the tempo before
 * or to the first one, whatever number is stored with them (`Score::rebuildTempoAndTimeSigMaps`).
 */
export const placeTempos = ({ bars, tempos }: Shared) => {
    let first: number | undefined;
    let last = DEFAULT_BPM;
    let previous: { place: Place; mark: Extract<Mark, { kind: "tempo" }> } | undefined;
    for (const tempo of [...tempos].sort((a, b) =>
        before(a.place, b.place) ? -1 : before(b.place, a.place) ? 1 : 0
    )) {
        const { place, hidden } = tempo;
        let { bpm } = tempo;
        if (tempo.follows && tempo.type === "aTempo") bpm = last;
        else if (tempo.follows && tempo.type === "tempoPrimo") bpm = first ?? DEFAULT_BPM;
        else if (!tempo.type) first ??= bpm;
        if (!(bpm > 0)) continue;
        last = bpm;
        const shown = readTempoText(tempo.text);
        if (previous && !before(previous.place, place)) {
            // Newer files repeat a mark on other staves, some shown and some hidden: it is one mark, shown if any is.
            const { mark } = previous;
            if (mark.hidden && !hidden) Object.assign(mark, { metronome: undefined, ...shown, hidden });
            mark.bpm = bpm;
            continue;
        }
        const mark = { kind: "tempo" as const, at: place[1], bpm, hidden, ...shown };
        bars[place[0]].marks.push(mark);
        previous = { place, mark };
    }
    for (const bar of bars) bar.marks.sort((a, b) => compare(a.at, b.at));
};
