/*
 * Follows MuseScore Studio's MusicXML export (src/importexport/musicxml/internal/export), Copyright (C) 2021 MuseScore
 * Limited and others, under the GNU General Public License version 3, as this file is.
 */

import { SAVED_LANGUAGES } from "../../lyricsLanguages/saved";
import { escapeXml } from "../escapeXml";
import { beamsXml } from "./beams";
import { clefXml } from "./clefs";
import { add, compare, fraction, leastCommonMultiple, multiply, subtract, ZERO, type Fraction } from "./fraction";
import { UnreadableScoreError } from "./problems";
import type { Bar, Event, Lyric, Mark, Metronome, MuseScore, Note, Part, StaffBar, Tuplet } from "./score";

/** More divisions of a quarter note than any score needs, and still far from numbers that aren't exact. */
const MAX_DIVISIONS = 1_000_000;

/** Voices are numbered through a part's staves, as MuseScore's export does. */
const VOICES_PER_STAFF = 4;

const tag = (name: string, content: string | number | undefined, attributes = "") =>
    content === undefined ? "" : `<${name}${attributes}>${content}</${name}>`;

/** The parts of a quarter note that every time in the score is a whole number of. */
const divisionsOf = ({ bars, parts }: MuseScore): number => {
    let divisions = 1;
    const include = (time: Fraction) => {
        divisions = leastCommonMultiple(divisions, fraction(time[0] * 4, time[1])[1]);
        if (divisions > MAX_DIVISIONS) throw new UnreadableScoreError("Its times are too fine");
    };
    for (const { length, marks } of bars) [length, ...marks.map(({ at }) => at)].forEach(include);
    for (const { bars: staffBars } of parts.flatMap(({ staves }) => staves)) {
        for (const { voices, keys, clefs } of staffBars) {
            for (const { at, length } of voices.flat()) [at, length].forEach(include);
            for (const { at } of [...keys, ...clefs]) include(at);
        }
    }
    return divisions;
};

const metronomeXml = ({ beat, dots, perMinute, inParentheses }: Metronome) =>
    `<metronome parentheses="${inParentheses ? "yes" : "no"}">${tag("beat-unit", beat)}${"<beat-unit-dot/>".repeat(dots)}` +
    `${tag("per-minute", escapeXml(perMinute))}</metronome>`;

/** What a mark shows, one direction type each, and the sound it makes. */
const markXml = (mark: Mark): { types: string[]; sound: string } => {
    switch (mark.kind) {
        case "tempo": {
            const sound = `tempo="${mark.bpm}"`;
            // A hidden mark sets the tempo and shows nothing. The score view can't draw a direction with empty words.
            if (mark.hidden) return { types: ['<other-direction print-object="no">tempo</other-direction>'], sound };
            const words = mark.words || !mark.metronome ? [tag("words", escapeXml(mark.words))] : [];
            return { types: [...words, ...(mark.metronome ? [metronomeXml(mark.metronome)] : [])], sound };
        }
        case "segno":
        case "coda":
            return { types: [`<${mark.kind}/>`], sound: `${mark.kind}="${mark.kind}"` };
        default: {
            const sounds = {
                fine: 'fine="yes"',
                toCoda: 'tocoda="coda"',
                daCapo: 'dacapo="yes"',
                dalSegno: 'dalsegno="segno"',
            };
            return { types: [tag("words", escapeXml(mark.words))], sound: sounds[mark.kind] };
        }
    }
};

const directionXml = (mark: Mark) => {
    const { types, sound } = markXml(mark);
    const shown = types.map((type) => tag("direction-type", type)).join("");
    return `<direction placement="above">${shown}<sound ${sound}/></direction>`;
};

const lyricXml = ({ verse, syllabic, text, held }: Lyric) =>
    `<lyric number="${verse}">${tag("syllabic", syllabic)}${tag("text", escapeXml(text))}${held ? "<extend/>" : ""}</lyric>`;

/** The ends of the brackets over a voice's tuplets, at the first and the last event of each. */
const bracketsXml = (events: Event[]): Map<Event, string> => {
    const spans = new Map<Tuplet, { first: Event; last: Event; depth: number }>();
    for (const event of events) {
        event.tuplets.forEach((tuplet, depth) => {
            const span = spans.get(tuplet);
            if (span) span.last = event;
            else spans.set(tuplet, { first: event, last: event, depth });
        });
    }
    const xml = new Map<Event, string>();
    const append = (event: Event, type: string, depth: number) =>
        xml.set(event, `${xml.get(event) ?? ""}<tuplet type="${type}" number="${depth + 1}"/>`);
    for (const { first, last, depth } of spans.values()) {
        append(first, "start", depth);
        append(last, "stop", depth);
    }
    return xml;
};

/** A bar's elements in order, moving back and forward in time where one needs it. */
class BarWriter {
    private xml: string[] = [];
    private now = ZERO;

    constructor(private readonly divisions: number) {}

    duration(length: Fraction) {
        const [quarters, denominator] = multiply(length, [4 * this.divisions, 1]);
        return tag("duration", quarters / denominator);
    }

    moveTo(at: Fraction) {
        const move = subtract(at, this.now);
        if (move[0] > 0) this.xml.push(tag("forward", this.duration(move)));
        if (move[0] < 0) this.xml.push(tag("backup", this.duration([-move[0], move[1]])));
        this.now = at;
    }

    write(xml: string, length = ZERO) {
        if (xml) this.xml.push(xml);
        this.now = add(this.now, length);
    }

    toString() {
        return this.xml.join("");
    }
}

const pitchXml = ({ step, alter, octave }: Note, unpitched: boolean) =>
    unpitched
        ? tag("unpitched", tag("display-step", step) + tag("display-octave", octave))
        : tag("pitch", tag("step", step) + (alter ? tag("alter", alter) : "") + tag("octave", octave));

/** What writing a chord or rest needs besides itself. */
interface Around {
    duration: string;
    voice: number;
    /** The staff it is written on, in a part with several. */
    staff?: number;
    beam?: string;
    brackets?: string;
    unpitched: boolean;
}

const eventXml = (event: Event, { duration, voice, staff, beam = "", brackets = "", unpitched }: Around): string => {
    const { value, dots, grace, staccato, notes } = event;
    const ratios = event.sharesValue ? [...event.tuplets, { actual: 2, normal: 1 }] : event.tuplets;
    const written = [
        tag("voice", voice),
        tag("type", value),
        "<dot/>".repeat(dots),
        ratios.length
            ? tag(
                  "time-modification",
                  tag(
                      "actual-notes",
                      ratios.reduce((product, { actual }) => product * actual, 1)
                  ) +
                      tag(
                          "normal-notes",
                          ratios.reduce((product, { normal }) => product * normal, 1)
                      )
              )
            : "",
        tag("staff", staff),
    ].join("");
    const lyrics = event.lyrics.map(lyricXml).join("");
    const notations = (content: string) => (content ? tag("notations", content) : "");
    if (!notes.length) {
        if (event.hidden) return tag("forward", duration + tag("voice", voice) + tag("staff", staff));
        const rest = value ? "<rest/>" : '<rest measure="yes"/>';
        return tag("note", rest + duration + written + notations(brackets) + lyrics);
    }
    return notes
        .map((note, i) => {
            const isFirst = i === 0;
            // A note that isn't played has no ties, which only sound.
            const ties = note.cue ? [] : [...(note.tiedFrom ? ["stop"] : []), ...(note.tiedOn ? ["start"] : [])];
            return tag(
                "note",
                [
                    grace ? `<grace${grace === "slashed" ? ' slash="yes"' : ""}/>` : "",
                    note.cue ? "<cue/>" : "",
                    isFirst ? "" : "<chord/>",
                    pitchXml(note, unpitched),
                    grace ? "" : duration,
                    ...ties.map((type) => `<tie type="${type}"/>`),
                    written,
                    isFirst ? beam : "",
                    notations(
                        [
                            ...ties.map((type) => `<tied type="${type}"/>`),
                            isFirst ? brackets : "",
                            isFirst && staccato ? "<articulations><staccato/></articulations>" : "",
                        ].join("")
                    ),
                    isFirst ? lyrics : "",
                ].join("")
            );
        })
        .join("");
};

const timeXml = ({ beats, beatType, symbol, hidden }: NonNullable<StaffBar["time"]>, number: string) =>
    tag(
        "time",
        tag("beats", escapeXml(beats)) + tag("beat-type", escapeXml(beatType)),
        `${number}${symbol ? ` symbol="${symbol}"` : ""}${hidden ? ' print-object="no"' : ""}`
    );

/** One element for every staff when they agree, or else one for each that has it. */
const forStaves = <T>(ofStaff: Array<T | undefined>, xml: (value: T, number: string) => string): string => {
    const each = ofStaff.map((value) => value && xml(value, ""));
    if (each.every((one) => one === each[0])) return each[0] ?? "";
    return ofStaff.map((value, s) => (value ? xml(value, ` number="${s + 1}"`) : "")).join("");
};

/** A bar's `<attributes>`, each at its time: what the bar starts with, then changes inside it. */
const attributesOf = (part: Part, b: number, divisions: number): Array<{ at: Fraction; xml: string }> => {
    const bars = part.staves.map(({ bars }) => bars[b]);
    const times: Fraction[] = [ZERO];
    for (const { at } of bars.flatMap(({ keys, clefs }) => [...keys, ...clefs])) {
        if (!times.some((time) => compare(time, at) === 0)) times.push(at);
    }
    const isAt = (time: Fraction) => (change: { at: Fraction }) => compare(change.at, time) === 0;
    return times.sort(compare).flatMap((at) => {
        const starts = b === 0 && at[0] === 0;
        const xml = [
            starts ? tag("divisions", divisions) : "",
            forStaves(
                bars.map(({ keys }) => keys.filter(isAt(at)).pop() ?? (starts ? { fifths: 0 } : undefined)),
                ({ fifths }, number) => tag("key", tag("fifths", fifths), number)
            ),
            at[0] === 0
                ? forStaves(
                      bars.map(({ time }) => time),
                      timeXml
                  )
                : "",
            starts && bars.length > 1 ? tag("staves", bars.length) : "",
            ...bars.map(({ clefs }, s) => {
                const clef = clefs.filter(isAt(at)).pop()?.clef ?? (starts ? part.staves[s].clef : undefined);
                return clef ? tag("clef", clefXml(clef), bars.length > 1 ? ` number="${s + 1}"` : "") : "";
            }),
            ...part.staves.map(({ lines }, s) =>
                starts && lines !== 5
                    ? tag("staff-details", tag("staff-lines", lines), bars.length > 1 ? ` number="${s + 1}"` : "")
                    : ""
            ),
        ].join("");
        return xml ? [{ at, xml: tag("attributes", xml) }] : [];
    });
};

const leftBarline = ({ startsRepeat, endingStarts }: Bar) =>
    startsRepeat || endingStarts
        ? tag(
              "barline",
              (endingStarts ? `<ending number="${escapeXml(endingStarts)}" type="start"/>` : "") +
                  (startsRepeat ? '<repeat direction="forward"/>' : ""),
              ' location="left"'
          )
        : "";

const rightBarline = ({ endsRepeat, endingEnds }: Bar) => {
    if (!endsRepeat && !endingEnds) return "";
    const ending = endingEnds
        ? `<ending number="${escapeXml(endingEnds.numbers)}" type="${endingEnds.closed ? "stop" : "discontinue"}"/>`
        : "";
    const times = endsRepeat && endsRepeat > 2 ? ` times="${endsRepeat}"` : "";
    return tag("barline", ending + (endsRepeat ? `<repeat direction="backward"${times}/>` : ""), ' location="right"');
};

const barXml = (score: MuseScore, p: number, b: number, divisions: number): string => {
    const bar = score.bars[b];
    const part = score.parts[p];
    const writer = new BarWriter(divisions);
    writer.write(leftBarline(bar));
    // Marks for the whole score are written once, in the first part, among its first voice's notes.
    const between = [
        ...attributesOf(part, b, divisions),
        ...(p === 0 ? bar.marks.map((mark) => ({ at: mark.at, xml: directionXml(mark) })) : []),
    ].sort((a, b) => compare(a.at, b.at));
    const writeUntil = (at: Fraction) => {
        while (between.length && compare(between[0].at, at) <= 0) {
            writer.moveTo(between[0].at);
            writer.write(between.shift()!.xml);
        }
    };
    writeUntil(ZERO);
    part.staves.forEach(({ bars }, s) => {
        const staffBar = bars[b];
        const { meter, stretch } = staffBar;
        const short = subtract(fraction(meter.beats, meter.beatType), multiply(bar.length, stretch));
        const missing = b === 0 && short[0] > 0 ? short : ZERO;
        staffBar.voices.forEach((events, v) => {
            const beams = beamsXml(events, { ...staffBar, missing });
            const brackets = bracketsXml(events);
            for (const event of events) {
                writeUntil(event.at);
                writer.moveTo(event.at);
                const around: Around = {
                    duration: writer.duration(event.length),
                    voice: s * VOICES_PER_STAFF + v + 1,
                    staff: bars.length && part.staves.length > 1 ? s + 1 + event.staffMove : undefined,
                    beam: beams.get(event),
                    brackets: brackets.get(event),
                    unpitched: part.unpitched,
                };
                writer.write(eventXml(event, around), event.length);
            }
            if (events.length) writeUntil(bar.length);
        });
    });
    writeUntil(bar.length);
    writer.moveTo(bar.length);
    writer.write(rightBarline(bar));
    return tag("measure", `${writer}`, ` number="${bar.number}"${bar.counted ? "" : ' implicit="yes"'}`);
};

/** The score as MusicXML text, as MuseScore's own export would write what the app uses. */
export const toMusicXml = (score: MuseScore): string => {
    const divisions = divisionsOf(score);
    const partList = score.parts.map(
        ({ name, shortName }, p) =>
            `<score-part id="P${p + 1}">${tag("part-name", escapeXml(name))}` +
            `${shortName ? tag("part-abbreviation", escapeXml(shortName)) : ""}</score-part>`
    );
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<score-partwise version="4.0">',
        ...(score.title ? [tag("work", tag("work-title", escapeXml(score.title)))] : []),
        // As MuseScore's own export writes a score's properties.
        ...(score.languages
            ? [
                  "<identification><miscellaneous>",
                  tag("miscellaneous-field", escapeXml(score.languages), ` name="${SAVED_LANGUAGES}"`),
                  "</miscellaneous></identification>",
              ]
            : []),
        "<part-list>",
        ...partList,
        "</part-list>",
        ...score.parts.flatMap((_, p) => [
            `<part id="P${p + 1}">`,
            ...score.bars.map((_, b) => barXml(score, p, b, divisions)),
            "</part>",
        ]),
        "</score-partwise>",
        "",
    ].join("\n");
};
