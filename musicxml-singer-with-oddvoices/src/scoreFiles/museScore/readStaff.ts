/*
 * Based on MuseScore Studio's own readers (src/engraving/rw/read302 to read460), Copyright (C) 2021 MuseScore Limited
 * and others, under the GNU General Public License version 3, as this file is.
 */

import { child, childNumber, children, childText } from "./dom";
import { compare, ZERO, type Fraction } from "./fraction";
import { unreadable } from "./problems";
import { before, type DrumLines, type Shared, type StaffContext } from "./reading";
import { readVoice } from "./readVoice";
import type { Event, Part, Staff, StaffBar } from "./score";
import { COMMON_TIME, lengthOf, measuresOf, readSignature, readTimeSignature, timeSignaturesOf } from "./signatures";

/** The bars under a repeat sign (%), written out: each is the bar as many bars before it as the sign repeats. */
const writeOutRepeatedBars = (bars: StaffBar[], measures: Element[], shared: Shared) => {
    const signs = measures.map((measure) => {
        const sign = measure.querySelector("voice > MeasureRepeat, voice > RepeatMeasure");
        return sign ? (childNumber(sign, "subtype") ?? 1) : undefined;
    });
    const repeated = measures.map(
        (measure, i) => childNumber(measure, "measureRepeatCount") ?? (signs[i] === undefined ? 0 : 1)
    );
    repeated.forEach((count, i) => {
        if (!count) return;
        const first = i - count + 1;
        const group = signs.slice(Math.max(first, 0), first + 4).find((sign) => sign !== undefined) ?? 1;
        const { length } = shared.bars[i];
        if (i < group) {
            bars[i].voices = [[restOf(length)]];
            return;
        }
        if (compare(shared.bars[i - group].length, length)) unreadable(`Bar ${i + 1} repeats one of another length`);
        bars[i].voices = bars[i - group].voices;
    });
    return repeated.map((count) => count > 0);
};

const restOf = (length: Fraction): Event => ({
    at: ZERO,
    length,
    dots: 0,
    tuplets: [],
    hidden: false,
    staffMove: 0,
    sharesValue: false,
    staccato: false,
    notes: [],
    lyrics: [],
});

const notesIn = (element: Element) => element.getElementsByTagName("Note").length;

/** Every note in the file is in the score: nothing this reader passed over held one. */
const checkNotes = (bars: StaffBar[], measures: Element[], writtenOut: boolean[]) =>
    bars.forEach((bar, i) => {
        if (writtenOut[i]) return;
        const read = bar.voices.flat().reduce((sum, event) => sum + event.notes.length, 0);
        // A trill or turn can hold the note it goes to, which is only a sign beside it.
        const signs = Array.from(measures[i].getElementsByTagName("Ornament")).reduce(
            (sum, at) => sum + notesIn(at),
            0
        );
        const inFile = notesIn(measures[i]) - signs;
        if (read !== inFile) unreadable(`Bar ${i + 1} has ${inFile} notes, and ${read} were read`);
    });

/** Where the instrument's percussion notes are written, on a staff of five lines. */
const readDrums = (instrument: Element | undefined, lines: number): DrumLines => {
    const lower = { 1: 8, 3: 2 }[lines] ?? 0;
    return new Map(
        children(instrument, "Drum").map((drum) => {
            const line = childNumber(drum, "line") ?? childNumber(child(drum, "head"), "line") ?? 0;
            return [Number(drum.getAttribute("pitch")), line + lower];
        })
    );
};

export const readStaff = (
    definition: Element,
    music: Element | undefined,
    part: Part,
    instrument: Element | undefined,
    shared: Shared
): Staff => {
    const lines = childNumber(child(definition, "StaffType"), "lines") ?? 5;
    const staff: StaffContext = {
        shared,
        ottavas: [],
        pitches: [],
        signature: COMMON_TIME,
        drums: part.unpitched ? readDrums(instrument, lines) : undefined,
    };
    const measures = measuresOf(music);
    if (measures.length !== shared.bars.length) unreadable("A staff with another number of bars");
    const signatures = timeSignaturesOf(measures);
    const bars = measures.map((measure, i): StaffBar => {
        const signature = signatures[i];
        if (signature) staff.signature = readSignature(signature);
        const staffBar: StaffBar = {
            voices: [],
            keys: [],
            clefs: [],
            time: signature && readTimeSignature(signature),
            ...staff.signature,
        };
        if (compare(lengthOf(measure, staff.signature), shared.bars[i].length)) {
            unreadable(`Bar ${i + 1} is longer in one staff than in another`);
        }
        staffBar.voices = children(measure, "voice").map((voice, v) => readVoice(voice, v, i, staff, staffBar));
        return staffBar;
    });
    for (const { note, pitch, place } of staff.pitches) {
        const line = staff.ottavas.filter(({ from, to }) => !before(place, from) && (!to || before(place, to)));
        const sounding = line.reduce((sum, { semitones }) => sum + semitones, pitch);
        note.octave = Math.floor((sounding - note.alter) / 12) - 1;
    }
    const writtenOut = writeOutRepeatedBars(bars, measures, shared);
    checkNotes(bars, measures, writtenOut);
    return {
        clef: childText(definition, "defaultClef") ?? childText(definition, "defaultConcertClef") ?? "G",
        lines,
        bars,
    };
};
