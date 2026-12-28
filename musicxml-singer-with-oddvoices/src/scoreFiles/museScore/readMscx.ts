/*
 * Based on MuseScore Studio's own readers (src/engraving/rw/read302 to read460), Copyright (C) 2021 MuseScore Limited
 * and others, under the GNU General Public License version 3, as this file is.
 */

import { SAVED_LANGUAGES } from "../../lyricsLanguages/saved";
import { child, childNumber, children, childText, isOn, parseScoreXml } from "./dom";
import { ZERO } from "./fraction";
import { OldScoreError, unreadable } from "./problems";
import type { Shared } from "./reading";
import { readStaff } from "./readStaff";
import type { Bar, Mark, MuseScore, Part } from "./score";
import { COMMON_TIME, lengthOf, measuresOf, readSignature, timeSignaturesOf } from "./signatures";
import { placeTempos } from "./tempos";
import { readText } from "./text";

/** The newest format that can't be read: MuseScore 3's early tests wrote 3.00, and MuseScore 2 wrote 2.06. */
const TOO_OLD = 3;

/** The markers a bar can hold, by the label MuseScore gives them (`markerTypeTable`). */
const MARKERS: Record<string, "segno" | "coda" | "fine" | "toCoda"> = {
    segno: "segno",
    varsegno: "segno",
    codab: "coda",
    varcoda: "coda",
    codetta: "coda",
    fine: "fine",
    coda: "toCoda",
};

const readMarkers = (measure: Element, bar: Bar): Mark[] => [
    ...children(measure, "Marker").flatMap((marker): Mark[] => {
        const kind = MARKERS[childText(marker, "label") ?? ""];
        if (!kind) return [];
        if (kind === "segno" || kind === "coda") return [{ kind, at: ZERO }];
        return [{ kind, at: bar.length, words: kind === "fine" ? "Fine" : "To Coda" }];
    }),
    ...children(measure, "Jump").map((jump): Mark => {
        const kind = childText(jump, "jumpTo") === "start" ? "daCapo" : "dalSegno";
        return { kind, at: bar.length, words: readText(child(jump, "text")) || (kind === "daCapo" ? "D.C." : "D.S.") };
    }),
];

/** The bars every part shares, from the first staff: their lengths, numbers and repeats. */
const readBars = (music: Element | undefined): Bar[] => {
    const bars: Bar[] = [];
    const signatures = timeSignaturesOf(measuresOf(music));
    let signature = COMMON_TIME;
    let next = 1;
    let uncounted = 1;
    let sectionEnds = false;
    for (const element of children(music)) {
        if (element.tagName === "Measure" && !child(element, "multiMeasureRest")) {
            if (sectionEnds) next = uncounted = 1;
            sectionEnds = false;
            const changed = signatures[bars.length];
            if (changed) signature = readSignature(changed);
            const length = lengthOf(element, signature);
            // Numbers as MuseScore's export writes them (`MeasureNumberStateHandler`).
            next += childNumber(element, "noOffset") ?? 0;
            const counted = !isOn(element, "irregular");
            const number = counted ? `${next++}` : next === 1 && uncounted === 1 ? "0" : `X${uncounted++}`;
            const repeatEnd = child(element, "endRepeat");
            const bar: Bar = {
                length,
                number,
                counted,
                startsRepeat: !!child(element, "startRepeat"),
                endsRepeat: repeatEnd && (Number(repeatEnd.textContent) || 2),
                marks: [],
            };
            bar.marks = readMarkers(element, bar);
            bars.push(bar);
        }
        sectionEnds ||= children(element, "LayoutBreak").some(
            (at) => childText(at, "subtype") === "section" && childText(at, "startWithMeasureOne") !== "0"
        );
    }
    return bars;
};

/** One of the score's properties (File, Project properties). */
const propertyOf = (score: Element, name: string): string | undefined =>
    children(score, "metaTag")
        .find((tag) => tag.getAttribute("name") === name)
        ?.textContent?.trim() || undefined;

const titleOf = (score: Element): string | undefined => {
    const frames = children(child(score, "Staff"), "VBox");
    const title = frames
        .flatMap((frame) => children(frame, "Text"))
        .find((text) => /^title$/i.test(childText(text, "style") ?? ""));
    return readText(child(title, "text")).replace(/\s+/g, " ") || propertyOf(score, "workTitle");
};

/** Reads the text of a score saved by MuseScore 3 or 4 (.mscx). Throws one of `problems.ts` when it can't. */
export const readMscx = (text: string): MuseScore => {
    const root = parseScoreXml(text);
    if (root.tagName !== "museScore") return unreadable("Not a MuseScore score");
    if (!(Number.parseFloat(root.getAttribute("version") ?? "") > TOO_OLD)) {
        throw new OldScoreError(`Format ${root.getAttribute("version")}`);
    }
    const score = child(root, "Score");
    const music = children(score, "Staff");
    const shared: Shared = { bars: readBars(music[0]), tempos: [] };
    let staffIndex = 0;
    const parts = children(score, "Part").map((element, p): Part => {
        const instrument = child(element, "Instrument");
        const part: Part = {
            name: readText(child(instrument, "longName")) || childText(element, "trackName") || `Part ${p + 1}`,
            shortName: readText(child(instrument, "shortName")) || undefined,
            unpitched: isOn(instrument, "useDrumset"),
            staves: [],
        };
        part.staves = children(element, "Staff").map((definition) =>
            readStaff(definition, music[staffIndex++], part, instrument, shared)
        );
        return part;
    });
    if (!score || !shared.bars.length || music.length !== staffIndex) unreadable("Its staves and parts don't match");
    placeTempos(shared);
    return {
        title: titleOf(score!),
        languages: propertyOf(score!, SAVED_LANGUAGES),
        bars: shared.bars,
        parts,
    };
};
