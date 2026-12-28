// A saved MuseScore score as it is played, for when the add-on that reads the open score (liveScore.ts) is off. It
// keeps to the tempo marks: fermatas and gradual changes of tempo, which only the open score's own clock knows, are
// sung in the tempo around them.

import { type Fraction } from "../scoreFiles/museScore/fraction";
import { readMscx } from "../scoreFiles/museScore/readMscx";
import type { Bar, Event, Mark, Note } from "../scoreFiles/museScore/score";
import { type BarNote, NO_MARKS, type PlayedBar, type PlayedScore } from "./playedScore";

const DEFAULT_BPM = 120;
const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const quarters = ([numerator, denominator]: Fraction) => (4 * numerator) / denominator;
const numbersIn = (text: string) => (text.match(/\d+/g) ?? []).map(Number);

const isTempo = (mark: Mark): mark is Extract<Mark, { kind: "tempo" }> => mark.kind === "tempo";

/** The bars' marks and their clocks. A tempo lasts until the next one, in the order the score is written. */
const readBars = (bars: Bar[]): PlayedBar[] => {
    let bpm = DEFAULT_BPM;
    return bars.map((bar): PlayedBar => {
        const changes = [
            { at: 0, bpm },
            ...bar.marks.filter(isTempo).map((mark) => ({ at: quarters(mark.at), bpm: mark.bpm })),
        ];
        bpm = changes[changes.length - 1].bpm;
        const secondsAt = (at: number) =>
            changes.reduce((seconds, change, i) => {
                const end = Math.min(at, changes[i + 1]?.at ?? at);
                return end > change.at ? seconds + ((end - change.at) * 60) / change.bpm : seconds;
            }, 0);
        const has = (kind: Mark["kind"]) => bar.marks.some((mark) => mark.kind === kind);
        return {
            marks: {
                ...NO_MARKS,
                forward: bar.startsRepeat,
                ...(bar.endsRepeat ? { backward: { times: bar.endsRepeat } } : {}),
                ...(bar.endingStarts ? { endingStart: numbersIn(bar.endingStarts) } : {}),
                endingStop: Boolean(bar.endingEnds),
                segno: has("segno"),
                coda: has("coda"),
                toCoda: has("toCoda"),
                daCapo: has("daCapo"),
                dalSegno: has("dalSegno"),
                fine: has("fine"),
            },
            seconds: secondsAt(quarters(bar.length)),
            secondsAt,
        };
    });
};

const midiPitch = ({ step, alter, octave }: Note) => 12 * (octave + 1) + STEPS[step] + alter;

const readEvent = (event: Event, bar: number): BarNote[] => {
    const notes = event.notes.filter(({ cue }) => !cue);
    if (event.grace || !notes.length) return [];
    return [
        {
            bar,
            at: quarters(event.at),
            length: quarters(event.length),
            pitches: notes.map((note) => ({ pitch: midiPitch(note), tiedOn: note.tiedOn })),
            staccato: event.staccato,
            lyrics: event.lyrics
                .filter(({ text }) => text.trim())
                .map(({ verse, text, syllabic }) => ({
                    verse,
                    text,
                    isHyphened: syllabic === "begin" || syllabic === "middle",
                })),
        },
    ];
};

export const readSavedScore = (mscx: string): PlayedScore => {
    const score = readMscx(mscx);
    return {
        name: score.title ?? "",
        languages: score.languages,
        bars: readBars(score.bars),
        parts: score.parts
            .map((part, index) => ({ ...part, index }))
            .filter(({ unpitched }) => !unpitched)
            .map(({ name, index, staves }) => ({
                name,
                index,
                lines: staves.flatMap(({ bars }) => {
                    const voices = Math.max(0, ...bars.map((bar) => bar.voices.length));
                    return Array.from({ length: voices }, (_, voice) =>
                        bars.flatMap((bar, i) => (bar.voices[voice] ?? []).flatMap((event) => readEvent(event, i)))
                    );
                }),
            })),
    };
};
