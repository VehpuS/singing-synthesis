import { Measure, MeasureNote, MusicXmlJson, OrderedXMLNode } from "./types";
import { hasWords, lyricsByVerse } from "./verseNumbers";
import { findAllChildrenByTagName, getAllChildren, getAttributeValue, getTagName } from "./xmlHelpers";

// The order a score's measures are sung in (openspec/changes/sing-repeats-and-verses): repeats, first and second
// endings, da capo, dal segno, coda and fine are followed, and each time through takes its own verse.

/** One measure as it is sung: which one, and the verse sung there when several are written. */
export interface PlayedMeasure {
    /** The measure's place in the score, from 0. */
    measureIdx: number;
    /** From 1; a passage with fewer verses starts again from its first. */
    verse: number;
}

/**
 * How a score with several verses is sung: the score's repeats as written, the whole score as often as every verse
 * needs, or once through with one verse.
 */
export type VerseChoice = "written" | "every" | number;

export interface PlayOrder {
    measures: PlayedMeasure[];
    /** The ways this score can be sung, the usual one first; empty when no note has more than one verse. */
    choices: VerseChoice[];
    /** The one `measures` follows; undefined when there are no choices. */
    choice?: VerseChoice;
}

/** A repeated passage is sung at most this often, whatever the file says. */
const MAX_TIMES = 12;
/** A score that would unfold to more measures than this (and has fewer) is sung straight through instead. */
const MAX_MEASURES = 5000;

/** Measures under one bracket: "1.", or "1., 2." */
interface Ending {
    from: number;
    to: number;
    times: number[];
}

/** What a measure's barlines and signs say about the order. */
export interface MeasureMarks {
    forward: boolean;
    /** Repeat from here; `times` is how often the passage is sung in all, when the score says. */
    backward?: { times?: number };
    endingStart?: number[];
    endingStop: boolean;
    segno: boolean;
    coda: boolean;
    toCoda: boolean;
    daCapo: boolean;
    dalSegno: boolean;
    fine: boolean;
}

const children = (el: unknown) => getAllChildren(el as OrderedXMLNode<string, object>) as unknown[];

/** What a measure's barlines and sounds say, in any part: some programs write them in the first part only. */
const readMarks = (sameMeasure: Array<Measure | undefined>): MeasureMarks => {
    const marks: MeasureMarks = {
        forward: false,
        endingStop: false,
        segno: false,
        coda: false,
        toCoda: false,
        daCapo: false,
        dalSegno: false,
        fine: false,
    };
    const readSound = (sound: unknown) => {
        marks.segno ||= getAttributeValue(sound, "segno") !== undefined;
        marks.coda ||= getAttributeValue(sound, "coda") !== undefined;
        marks.toCoda ||= getAttributeValue(sound, "tocoda") !== undefined;
        marks.daCapo ||= getAttributeValue(sound, "dacapo") === "yes";
        marks.dalSegno ||= getAttributeValue(sound, "dalsegno") !== undefined;
        marks.fine ||= getAttributeValue(sound, "fine") !== undefined;
    };
    for (const child of sameMeasure.flatMap((measure) => children(measure))) {
        if (getTagName(child) === "sound") readSound(child);
        if (getTagName(child) === "direction") findAllChildrenByTagName(child, "sound").forEach(readSound);
        if (getTagName(child) !== "barline") continue;
        for (const mark of children(child)) {
            if (getTagName(mark) === "repeat") {
                if (getAttributeValue(mark, "direction") === "forward") marks.forward = true;
                else {
                    const times = parseInt(getAttributeValue(mark, "times") ?? "", 10);
                    marks.backward = { times: times > 0 ? times : marks.backward?.times };
                }
            }
            if (getTagName(mark) === "ending") {
                if (getAttributeValue(mark, "type") === "start") {
                    marks.endingStart = (getAttributeValue(mark, "number") ?? "").match(/\d+/g)?.map(Number) ?? [];
                } else marks.endingStop = true;
            }
        }
    }
    return marks;
};

/** The endings side by side, such as "1." and "2.", in groups. An ending left open lasts for its first measure. */
const readEndings = (marks: MeasureMarks[]): Ending[][] => {
    const groups: Ending[][] = [];
    marks.forEach(({ endingStart }, from) => {
        if (!endingStart) return;
        const next = marks.findIndex((m, i) => i > from && m.endingStart);
        const stop = marks.findIndex((m, i) => i >= from && m.endingStop);
        const ending = { from, to: stop < 0 || (next > 0 && stop >= next) ? from : stop, times: endingStart };
        const group = groups[groups.length - 1];
        if (group && group[group.length - 1].to === from - 1) group.push(ending);
        else groups.push([ending]);
    });
    return groups;
};

/**
 * The measures in the order the marks give. With `verse`, once through with that verse: no passage is repeated, and of
 * several endings the verse's own is sung (or the last).
 */
const followMarks = (marks: MeasureMarks[], verses: number[], verse?: number): PlayedMeasure[] | undefined => {
    const endings = readEndings(marks);
    const played: PlayedMeasure[] = [];
    const timesSung = marks.map(() => 0);
    const segno = marks.findIndex((m) => m.segno);
    let start = 0;
    let pass = 1;
    // After a da capo or dal segno, repeats are not taken again.
    let jumped = false;
    let takeRepeats = verse === undefined;
    let group: Ending[] | undefined;
    let i = 0;
    while (i < marks.length) {
        if (played.length > Math.max(MAX_MEASURES, marks.length)) return undefined;
        const mark = marks[i];
        if (group && i > group[group.length - 1].to) {
            group = undefined;
            start = i;
            pass = 1;
        }
        if (mark.forward && i !== start) {
            start = i;
            pass = 1;
        }
        const endingGroup = endings.find((g) => g.some(({ from }) => from === i));
        if (endingGroup) {
            group = endingGroup;
            const time = verse ?? (takeRepeats ? pass : undefined);
            const last = endingGroup[endingGroup.length - 1];
            const chosen = endingGroup.find(({ times }) => time !== undefined && times.includes(time)) ?? last;
            if (chosen.from !== i) {
                i = endingGroup.find(({ from }) => from === i)!.to + 1;
                continue;
            }
        }
        timesSung[i] += 1;
        played.push({ measureIdx: i, verse: verse ?? Math.max(pass, timesSung[i]) });
        if (jumped && mark.fine) break;
        if (jumped && mark.toCoda) {
            const coda = marks.findIndex((m, j) => j > i && m.coda);
            if (coda > 0) {
                i = start = coda;
                pass = 1;
                takeRepeats = verse === undefined;
                continue;
            }
        }
        if (mark.backward && takeRepeats) {
            const times =
                mark.backward.times ??
                (group ? Math.max(...group.flatMap((ending) => ending.times), 1) : Math.max(2, ...verses.slice(start, i + 1)));
            if (pass < Math.min(times, MAX_TIMES)) {
                pass += 1;
                i = start;
                continue;
            }
            if (!group) {
                start = i + 1;
                pass = 1;
            }
        }
        if (!jumped && (mark.daCapo || (mark.dalSegno && segno >= 0 && segno <= i))) {
            jumped = true;
            takeRepeats = false;
            group = undefined;
            i = start = mark.daCapo ? 0 : segno;
            pass = 1;
            continue;
        }
        i += 1;
    }
    return played;
};

const straightThrough = (marks: MeasureMarks[]): PlayedMeasure[] => marks.map((_, measureIdx) => ({ measureIdx, verse: 1 }));

/** The order as written: the marks are followed, and `verses` is how many verses each measure has. */
export const writtenOrder = (marks: MeasureMarks[], verses: number[]): PlayedMeasure[] =>
    followMarks(marks, verses) ?? straightThrough(marks);

/** The verses written under each measure, where a note has more than one: the numbers any such note has. */
const readVerses = (sameMeasure: Array<Measure | undefined>): number[] => {
    const verses = new Set<number>();
    for (const note of sameMeasure.flatMap((measure) => findAllChildrenByTagName(measure, "note"))) {
        const sung = [...lyricsByVerse(note as MeasureNote)].filter(([, lyric]) => hasWords(lyric)).map(([verse]) => verse);
        if (sung.length > 1) sung.forEach((verse) => verses.add(verse));
    }
    return [...verses];
};

/** The order a score is sung in; `wanted` is one of its `choices` (the usual one without it). */
export const readPlayOrder = (parsedMusicXml: MusicXmlJson, wanted?: VerseChoice): PlayOrder => {
    const parts = findAllChildrenByTagName(parsedMusicXml[1], "part").map(
        (part) => findAllChildrenByTagName(part, "measure") as unknown as Measure[]
    );
    const numMeasures = Math.max(0, ...parts.map((measures) => measures.length));
    const sameMeasure = Array.from({ length: numMeasures }, (_, i) => parts.map((measures) => measures[i]));
    const marks = sameMeasure.map(readMarks);
    const versesOf = sameMeasure.map(readVerses);
    const highest = versesOf.map((verses) => Math.min(Math.max(1, ...verses), MAX_TIMES));
    const straight = straightThrough(marks);
    const written = writtenOrder(marks, highest);

    const verses = [...new Set(versesOf.flat())].sort((a, b) => a - b);
    if (verses.length < 2) return { measures: written, choices: [] };

    // How often the whole score has to be sung before every verse has had its turn.
    const timesSung = marks.map(() => 0);
    for (const { measureIdx } of written) timesSung[measureIdx] += 1;
    const rounds = Math.max(1, ...timesSung.map((times, i) => (times ? Math.ceil(highest[i] / times) : 1)));
    const hasRepeats = timesSung.some((times) => times > 1);
    const choices: VerseChoice[] = !hasRepeats
        ? [...verses, "every"]
        : rounds === 1
          ? ["every", ...verses]
          : ["written", "every", ...verses];
    const choice = wanted !== undefined && choices.includes(wanted) ? wanted : choices[0];

    if (typeof choice === "number") return { measures: followMarks(marks, highest, choice) ?? straight, choices, choice };
    if (choice === "written" || rounds === 1) return { measures: written, choices, choice };
    const every = Array.from({ length: rounds }, (_, round) =>
        written.map(({ measureIdx, verse }) => ({ measureIdx, verse: verse + round * timesSung[measureIdx] }))
    ).flat();
    return { measures: every, choices, choice };
};
