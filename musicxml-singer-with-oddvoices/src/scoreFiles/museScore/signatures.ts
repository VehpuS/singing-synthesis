/*
 * Based on MuseScore Studio's own readers (src/engraving/rw/read302 to read460), Copyright (C) 2021 MuseScore Limited
 * and others, under the GNU General Public License version 3, as this file is.
 */

import { child, childNumber, children, childText, isOn } from "./dom";
import { divide, fraction, parseFraction, type Fraction } from "./fraction";
import { unreadable } from "./problems";
import type { Meter, StaffBar } from "./score";

/** The time signature a staff is in, and how much longer its notes are written than they last. */
export interface Signature {
    meter: Meter;
    stretch: Fraction;
}

export const COMMON_TIME: Signature = { meter: { beats: 4, beatType: 4 }, stretch: fraction(1) };

export const readSignature = (element: Element): Signature => {
    const meter = { beats: childNumber(element, "sigN") ?? 4, beatType: childNumber(element, "sigD") ?? 4 };
    const stretch = fraction(childNumber(element, "stretchN") ?? 1, childNumber(element, "stretchD") ?? 1);
    if (!(meter.beats > 0) || !(meter.beatType > 0) || stretch[0] <= 0) unreadable("A time signature of nothing");
    return { meter, stretch };
};

const FILLS_TIME = ["Chord", "Rest", "MeasureRepeat", "RepeatMeasure", "location"];

/** The time signature each measure starts with. One written after a measure's notes is for the next measure. */
export const timeSignaturesOf = (measures: Element[]): Array<Element | undefined> => {
    let fromLast: Element | undefined;
    return measures.map((measure) => {
        let opening = fromLast;
        fromLast = undefined;
        let started = false;
        for (const element of children(child(measure, "voice"))) {
            if (FILLS_TIME.includes(element.tagName)) started = true;
            if (element.tagName !== "TimeSig" || isOn(element, "isCourtesy")) continue;
            if (started) fromLast = element;
            else opening = element;
        }
        return opening;
    });
};

export const lengthOf = (measure: Element, { meter, stretch }: Signature): Fraction => {
    const own = measure.getAttribute("len");
    const length = own ? parseFraction(own) : divide(fraction(meter.beats, meter.beatType), stretch);
    return length[0] > 0 ? length : unreadable("A bar of no length");
};

/** The staff's bars. A measure "written" for a multi-bar rest only stands for the ones after it. */
export const measuresOf = (music: Element | undefined) =>
    children(music, "Measure").filter((measure) => !child(measure, "multiMeasureRest"));

export const readTimeSignature = (element: Element): StaffBar["time"] => ({
    beats: childText(element, "sigN") ?? "4",
    beatType: childText(element, "sigD") ?? "4",
    symbol: ({ "1": "common", "2": "cut" } as const)[childText(element, "subtype") ?? ""],
    hidden: childText(element, "visible") === "0",
});
