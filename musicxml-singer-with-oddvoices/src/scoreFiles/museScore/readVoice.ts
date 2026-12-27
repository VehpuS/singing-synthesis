/*
 * Based on MuseScore Studio's own readers (src/engraving/rw/read302 to read460), Copyright (C) 2021 MuseScore Limited
 * and others, under the GNU General Public License version 3, as this file is.
 */

import { child, childNumber, children, childText, isOn } from "./dom";
import { add, compare, divide, fraction, multiply, parseFraction, ZERO, type Fraction } from "./fraction";
import { unreadable } from "./problems";
import type { Place, StaffContext } from "./reading";
import {
    NOTE_VALUES,
    type Bar,
    type Event,
    type Lyric,
    type Note,
    type NoteValue,
    type StaffBar,
    type Tuplet,
} from "./score";
import { readText } from "./text";

const GRACE = /^(appoggiatura|acciaccatura|grace\d+(after)?)$/;
const GRACE_AFTER = /^grace\d+after$/;

/** The line of fifths from F, as MuseScore numbers spellings (`tpc`) from -1. */
const STEPS_IN_FIFTHS = "FCGDAEB";
const STEPS = "CDEFGAB";

const readSpelling = (note: Element): { step: string; alter: number } => {
    const fifths = (childNumber(note, "tpc") ?? 14) + 1;
    return { step: STEPS_IN_FIFTHS[((fifths % 7) + 7) % 7], alter: Math.floor(fifths / 7) - 2 };
};

/** Where a percussion note goes that its instrument has no line for. */
const MIDDLE_LINE = 4;

/** A percussion note's place, as a note on a treble staff: line 0 is the top line, F5 (`unpitch2xml`). */
const drumPlace = (line: number) => {
    const steps = 5 * 7 + 3 - line;
    return { step: STEPS[((steps % 7) + 7) % 7], octave: Math.floor(steps / 7), alter: 0 };
};

const readNote = (element: Element, chordIsSmall: boolean, place: Place, staff: StaffContext): Note => {
    const pitch = childNumber(element, "pitch") ?? unreadable("A note without a pitch");
    const ties = children(element, "Spanner").filter((spanner) => spanner.getAttribute("type") === "Tie");
    const note: Note = {
        ...(staff.drums ? drumPlace(staff.drums.get(pitch) ?? MIDDLE_LINE) : { ...readSpelling(element), octave: 0 }),
        tiedFrom: ties.some((tie) => child(tie, "prev")),
        tiedOn: ties.some((tie) => child(tie, "next")),
        cue: (chordIsSmall || isOn(element, "small")) && childText(element, "play") === "0",
    };
    if (!staff.drums) staff.pitches.push({ note, pitch, place });
    return note;
};

const readLyrics = (element: Element): Lyric[] =>
    children(element, "Lyrics")
        .map((lyric) => ({
            verse: (childNumber(lyric, "no") ?? 0) + 1,
            syllabic: childText(lyric, "syllabic") ?? "single",
            text: readText(child(lyric, "text")),
            held: !!childText(lyric, "ticks_f") || !!childNumber(lyric, "ticks"),
        }))
        .filter((lyric) => lyric.text)
        .sort((a, b) => a.verse - b.verse);

/** How long a chord or rest is written, before tuplets, and the note value it shows. */
const readLength = (element: Element, bar: Bar, stretch: Fraction) => {
    const type = childText(element, "durationType");
    const dots = childNumber(element, "dots") ?? 0;
    const duration = childText(element, "duration");
    if (type === "measure") {
        return { written: duration ? parseFraction(duration) : multiply(bar.length, stretch), dots: 0 };
    }
    if (!type || !Object.keys(NOTE_VALUES).includes(type)) return unreadable(`A note as long as "${type}"`);
    const value = type as NoteValue;
    const shown = multiply(NOTE_VALUES[value], fraction(2 ** (dots + 1) - 1, 2 ** dots));
    // The two notes of a tremolo each show the length of both.
    const written = duration ? parseFraction(duration) : shown;
    const sharesValue = compare(written, multiply(shown, [1, 2])) === 0;
    return { written, value, dots, sharesValue };
};

/** Reads a voice of a bar: its notes in order of time, and what stands between them. */
export const readVoice = (
    voice: Element,
    index: number,
    barIndex: number,
    staff: StaffContext,
    staffBar: StaffBar
): Event[] => {
    const bar = staff.shared.bars[barIndex];
    const events: Event[] = [];
    /** Grace notes after a chord are written before it. */
    let afterChord: Event[] = [];
    const tuplets: Tuplet[] = [];
    let at = ZERO;
    /** Where the last note ends, and the furthest that anything got: marks after the last note move freely. */
    let lastNoteEnds = ZERO;
    let furthest = ZERO;
    const moveBy = (length: Fraction) => {
        at = add(at, length);
        if (compare(at, furthest) > 0) furthest = at;
    };

    const readChordOrRest = (element: Element) => {
        const grace = children(element).find((at) => GRACE.test(at.tagName))?.tagName;
        const { written, value, dots, sharesValue = false } = readLength(element, bar, staff.signature.stretch);
        const inTuplets = tuplets.reduce(
            (length, { actual, normal }) => multiply(length, fraction(normal, actual)),
            written
        );
        const event: Event = {
            at,
            length: grace ? ZERO : divide(inTuplets, staff.signature.stretch),
            value,
            dots,
            tuplets: grace ? [] : [...tuplets],
            grace: grace ? (grace === "acciaccatura" ? "slashed" : "plain") : undefined,
            hidden: element.tagName === "Rest" && childText(element, "visible") === "0",
            staffMove: childNumber(element, "staffMove") ?? 0,
            sharesValue,
            staccato: children(element, "Articulation").some((mark) =>
                /staccato/i.test(childText(mark, "subtype") ?? "")
            ),
            beam: childText(element, "BeamMode"),
            notes: children(element, "Note")
                .sort((a, b) => (childNumber(a, "pitch") ?? 0) - (childNumber(b, "pitch") ?? 0))
                .map((note) => readNote(note, isOn(element, "small"), [barIndex, at], staff)),
            lyrics: grace ? [] : readLyrics(element),
        };
        if (element.tagName === "Chord" && !event.notes.length) unreadable("A chord without notes");
        if (grace && GRACE_AFTER.test(grace)) {
            afterChord.push(event);
            return;
        }
        events.push(event);
        if (grace) return;
        moveBy(event.length);
        lastNoteEnds = at;
        events.push(...afterChord.map((after) => ({ ...after, at })));
        afterChord = [];
    };

    for (const element of children(voice)) {
        switch (element.tagName) {
            case "Chord":
            case "Rest":
                readChordOrRest(element);
                break;
            case "Tuplet":
                tuplets.push({
                    actual: childNumber(element, "actualNotes") ?? unreadable("A tuplet without a count"),
                    normal: childNumber(element, "normalNotes") ?? unreadable("A tuplet without a count"),
                });
                break;
            case "endTuplet":
                tuplets.pop();
                break;
            case "location": {
                const moved = childText(element, "fractions");
                if (moved) moveBy(parseFraction(moved));
                break;
            }
            case "MeasureRepeat":
            case "RepeatMeasure":
                moveBy(bar.length);
                lastNoteEnds = at;
                break;
            case "KeySig":
                // A signature of the user's own making, with no place in the circle of fifths, counts as none.
                if (index === 0 && !isOn(element, "isCourtesy")) {
                    const fifths = childNumber(element, "concertKey") ?? childNumber(element, "accidental") ?? 0;
                    staffBar.keys.push({ at, fifths });
                }
                break;
            case "Clef":
                if (!isOn(element, "isCourtesy")) {
                    staffBar.clefs.push({ at, clef: childText(element, "concertClefType") ?? "G" });
                }
                break;
            case "Tempo":
                if (childText(element, "play") === "0") break;
                staff.shared.tempos.push({
                    place: [barIndex, at],
                    type: childText(element, "type"),
                    follows: isOn(element, "followText"),
                    // In the file, quarter notes a second.
                    bpm: Math.round((childNumber(element, "tempo") ?? 0) * 60 * 100) / 100,
                    hidden: childText(element, "visible") === "0",
                    text: child(element, "text"),
                });
                break;
            case "Spanner":
                readSpanner(element, [barIndex, at], staff);
                break;
            default:
                if (child(element, "durationType")) unreadable(`A "${element.tagName}" with a length`);
        }
    }
    // Another voice may stop early.
    const isShort = index === 0 && compare(furthest, bar.length) < 0;
    if (isShort || compare(lastNoteEnds, bar.length) > 0) unreadable(`Bar ${barIndex + 1} doesn't add up`);
    return events;
};

/** An ottava, whose notes sound elsewhere, or an ending's bracket. Slurs and other lines aren't used. */
const readSpanner = (spanner: Element, place: Place, staff: StaffContext) => {
    const type = spanner.getAttribute("type");
    if (type === "Ottava") {
        const ottava = child(spanner, "Ottava");
        if (ottava) {
            const [, distance, ending] = /^(8|15|22)(\w*)/.exec(childText(ottava, "subtype") ?? "8va") ?? [];
            const octaves = { "8": 1, "15": 2, "22": 3 }[distance] ?? 1;
            staff.ottavas.push({ from: place, semitones: octaves * (ending?.endsWith("b") ? -12 : 12) });
        } else if (child(spanner, "prev")) {
            const open = staff.ottavas.find((line) => !line.to);
            if (open) open.to = place;
        }
    }
    const volta = type === "Volta" ? child(spanner, "Volta") : undefined;
    if (volta) {
        const location = child(child(spanner, "next"), "location");
        const reachesInto = parseFraction(childText(location, "fractions") ?? "0")[0] > 0 ? 1 : 0;
        const bars = Math.max(1, (childNumber(location, "measures") ?? 0) + reachesInto);
        const numbers = (childText(volta, "endings") ?? "1").replace(/\s/g, "");
        const last = staff.shared.bars[Math.min(place[0] + bars, staff.shared.bars.length) - 1];
        staff.shared.bars[place[0]].endingStarts = numbers;
        last.endingEnds = { numbers, closed: childText(volta, "endHookType") === "1" };
    }
};
