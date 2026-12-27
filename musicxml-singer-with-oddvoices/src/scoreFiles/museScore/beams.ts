/*
 * Follows MuseScore Studio's beam groups (src/engraving/dom/groups.cpp), Copyright (C) 2021 MuseScore Limited and
 * others, under the GNU General Public License version 3, as this file is.
 */

import { add, compare, multiply, type Fraction } from "./fraction";
import type { Event, NoteValue, StaffBar } from "./score";

/** How many beams (or flags) each value has. */
const BEAMS: Partial<Record<NoteValue, number>> = {
    eighth: 1,
    "16th": 2,
    "32nd": 3,
    "64th": 4,
    "128th": 5,
    "256th": 6,
    "512th": 7,
    "1024th": 8,
};

const beamsOf = ({ value, notes }: Event) => (notes.length && value ? (BEAMS[value] ?? 0) : 0);

const innermost = ({ tuplets }: Event) => tuplets[tuplets.length - 1];

/** The stretches of a bar that eighths are beamed in, as MuseScore does by default (`Groups`), in beats. */
const eighthGroups = (beats: number, beatType: number): number[] => {
    if (beatType >= 8 && beats >= 3) {
        const threes = Math.floor(beats / 3) - (beats % 3 === 1 ? 1 : 0);
        return [...Array<number>(threes).fill(3), ...Array<number>((beats - threes * 3) / 2).fill(2)];
    }
    if (beatType === 4 && beats === 4) return [2, 2];
    if (beatType === 4 && beats === 5) return [3, 2];
    if (beatType === 4 && beats === 6) return [3, 3];
    return [beatType >= 8 ? 2 : 1];
};

/** What the beams of a staff's bar go by. Positions are as written, so a staff with its own signature has its own. */
export interface BeatsOfBar extends Pick<StaffBar, "meter" | "stretch"> {
    /** How much of a full bar is missing before it: a pickup's notes are beamed as at the end of one. */
    missing: Fraction;
}

const beatOf = (at: Fraction, { meter, stretch, missing }: BeatsOfBar): Fraction =>
    multiply(add(multiply(at, stretch), missing), [meter.beatType, 1]);

/** Whether a new group of beamed notes starts at a time. A note that is held over such a time doesn't break the beam. */
const startsGroup = (at: Fraction, bar: BeatsOfBar, short: boolean): boolean => {
    const [beat, isBetween] = beatOf(at, bar);
    if (isBetween !== 1) return false;
    const { beats, beatType } = bar.meter;
    // Notes shorter than an eighth stay within a quarter, or in 6/8 within three eighths.
    if (short && beatType < 8) return true;
    const groups = eighthGroups(beats, beatType);
    let start = 0;
    for (let i = 0; start < beat; i++) start += groups[i % groups.length];
    return start === beat;
};

/** The runs of notes that one beam joins: MuseScore's own choice for a note, or else by the beats of the bar. */
const beamedRuns = (events: Event[], bar: BeatsOfBar): Event[][] => {
    const runs: Event[][] = [];
    let run: Event[] = [];
    let previous: Event | undefined;
    const timed = events.filter(({ grace }) => !grace);
    /** Whether the beat that starts here, or the one before, has notes shorter than an eighth. */
    const isDivided = (at: Fraction) => {
        const beat = beatOf(at, bar)[0];
        return timed.some((event) => {
            const [numerator, denominator] = beatOf(event.at, bar);
            const own = Math.floor(numerator / denominator);
            return (own === beat || own === beat - 1) && !!event.value && (BEAMS[event.value] ?? 0) > 1;
        });
    };
    for (const event of timed) {
        const beams = event.beam === "no" ? 0 : beamsOf(event);
        const joins = (): boolean => {
            if (!run.length || !previous || event.beam === "begin") return false;
            if (event.beam && event.beam !== "auto") return true;
            if (compare(add(previous.at, previous.length), event.at) < 0) return false;
            const short = beams > 1 || innermost(event) !== innermost(previous);
            return !startsGroup(event.at, bar, short || (bar.meter.beatType === 4 && isDivided(event.at)));
        };
        if (!beams) run = [];
        else if (joins()) run.push(event);
        else runs.push((run = [event]));
        if (event.beam === "end") run = [];
        previous = event;
    }
    // Grace notes before the same note.
    let graces: Event[] = [];
    for (const event of events) {
        if (!event.grace || !beamsOf(event)) graces = [];
        else if (graces.length) graces.push(event);
        else runs.push((graces = [event]));
    }
    return runs.filter(({ length }) => length > 1);
};

/** The `<beam>` elements of each beamed event of a voice. */
export const beamsXml = (events: Event[], bar: BeatsOfBar): Map<Event, string> => {
    const xml = new Map<Event, string>();
    for (const run of beamedRuns(events, bar)) {
        run.forEach((event, i) => {
            const has = (at: number, beam: number) => !!run[at] && beamsOf(run[at]) >= beam;
            /** Whether the beam goes on into this note from the one before: "begin16" keeps one beam, "begin32" two. */
            const goesOn = (at: number, beam: number) =>
                has(at, beam) &&
                has(at - 1, beam) &&
                !(run[at].beam === "begin16" && beam > 1) &&
                !(run[at].beam === "begin32" && beam > 2);
            const kinds = Array.from({ length: beamsOf(event) }, (_, b) => {
                const from = goesOn(i, b + 1);
                const on = goesOn(i + 1, b + 1);
                if (from) return on ? "continue" : "end";
                if (on) return "begin";
                return i === 0 ? "forward hook" : "backward hook";
            });
            xml.set(event, kinds.map((kind, b) => `<beam number="${b + 1}">${kind}</beam>`).join(""));
        });
    }
    return xml;
};
