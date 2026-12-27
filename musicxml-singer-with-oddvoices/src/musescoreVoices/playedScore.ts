// What each part of a score sings when MuseScore plays it: every note with its time, repeats written out, and its
// syllable. The score comes from the add-on that reads the open score (liveScore.ts) or from the last saved file
// (savedScore.ts), and goes to the plugin as lines of text (musescore-voices/src/score.cpp).

import { type MeasureMarks, writtenOrder } from "../musicXmlParsing/playOrder";
import { guessLyricsLanguage, scriptOf } from "../sinsyInput/lyricsLanguage";

export interface PlayedScore {
    name: string;
    bars: PlayedBar[];
    parts: Array<{
        name: string;
        /** Each voice of each staff: a line that one singer could sing, or several where it has chords. */
        lines: BarNote[][];
    }>;
}

export interface PlayedBar {
    marks: MeasureMarks;
    seconds: number;
    /** Seconds from the bar's start to a place in it, in quarter notes. */
    secondsAt: (at: number) => number;
}

/** A chord as it stands in its bar, with times in quarter notes from the bar's start. */
export interface BarNote {
    bar: number;
    at: number;
    length: number;
    /** MIDI pitches, with cents as a fraction. */
    pitches: BarPitch[];
    staccato: boolean;
    lyrics: BarLyric[];
}

export interface BarPitch {
    pitch: number;
    /** Tied to the same pitch in the note after it. */
    tiedOn: boolean;
}

export interface BarLyric {
    /** From 1. */
    verse: number;
    text: string;
    /** Whether the next syllable goes on with the word. */
    isHyphened: boolean;
}

export const NO_MARKS: MeasureMarks = {
    forward: false,
    endingStop: false,
    segno: false,
    coda: false,
    toCoda: false,
    daCapo: false,
    dalSegno: false,
    fine: false,
};

/** Closer than this, one note begins where another ends. */
const JOINED_SECONDS = 0.002;

const versesOf = (notes: BarNote[]): number[] =>
    [...new Set(notes.flatMap(({ lyrics }) => lyrics.map(({ verse }) => verse)))].sort((a, b) => a - b);

/** The verse sung for `wanted` where these are written: that one or, counting on from the last, the first again. */
const verseFor = (wanted: number, verses: number[]): number | undefined =>
    verses.includes(wanted) ? wanted : verses[(wanted - 1) % verses.length];

/**
 * The verse a line sings in each bar played. A bar that the verse has no word for holds the word before, unless other
 * verses have words there, such as in a refrain: then it sings those (as oddVoiceJSON/verses.ts does).
 */
const chooseVerses = (byBar: Map<number, BarNote[]>, order: ReturnType<typeof writtenOrder>): Array<number | undefined> => {
    const chosen: Array<number | undefined> = [];
    for (let from = 0; from < order.length; ) {
        let to = from;
        while (to < order.length && order[to].verse === order[from].verse) to++;
        const passage = order.slice(from, to).map(({ measureIdx }) => byBar.get(measureIdx) ?? []);
        const verse = verseFor(order[from].verse, versesOf(passage.flat()));
        for (const notes of passage) {
            const here = versesOf(notes);
            chosen.push(verse !== undefined && here.includes(verse) ? verse : verseFor(order[from].verse, here));
        }
        from = to;
    }
    return chosen;
};

export interface SungLine {
    notes: Array<{ start: number; seconds: number; pitch: number; staccato: boolean }>;
    syllables: Array<{ time: number; text: string; isHyphened: boolean }>;
}

export interface SungPart {
    name: string;
    /** The oddvoices voice nearest the part's range. */
    voice: "air" | "cicada" | "quake";
    /** The language of its words, and their script (plan.ts). */
    language: string;
    script?: string;
    lines: SungLine[];
}

/** One line in the order it is played. `starts` has the time of each bar in that order. */
const singLine = (
    line: BarNote[],
    bars: PlayedBar[],
    order: ReturnType<typeof writtenOrder>,
    starts: number[]
): SungLine => {
    const byBar = new Map<number, BarNote[]>();
    for (const note of line) byBar.set(note.bar, [...(byBar.get(note.bar) ?? []), note]);
    const verses = chooseVerses(byBar, order);
    const sung: SungLine = { notes: [], syllables: [] };
    /** The notes that are tied to the next, by pitch. */
    let held = new Map<number, SungLine["notes"][number]>();
    order.forEach(({ measureIdx }, i) => {
        const { secondsAt } = bars[measureIdx];
        for (const { at, length, pitches, staccato, lyrics } of byBar.get(measureIdx) ?? []) {
            const start = starts[i] + secondsAt(at);
            const seconds = starts[i] + secondsAt(at + length) - start;
            const before = held;
            held = new Map();
            let isNew = false;
            for (const { pitch, tiedOn } of pitches) {
                let note = before.get(pitch);
                if (note && Math.abs(note.start + note.seconds - start) < JOINED_SECONDS) {
                    note.seconds = start + seconds - note.start;
                } else {
                    note = { start, seconds, pitch, staccato };
                    sung.notes.push(note);
                    isNew = true;
                }
                if (tiedOn) held.set(pitch, note);
            }
            const lyric = lyrics.find(({ verse, text }) => verse === verses[i] && text.trim());
            if (lyric && isNew) {
                sung.syllables.push({ time: start, text: lyric.text.trim(), isHyphened: lyric.isHyphened });
            }
        }
    });
    return sung;
};

/** Below these pitches, on average, a part is for the lower voice. */
const BASS_BELOW = 54;
const TENOR_BELOW = 62;

const voiceFor = (lines: SungLine[]): SungPart["voice"] => {
    const notes = lines.flatMap((line) => line.notes);
    const pitch = notes.reduce((sum, note) => sum + note.pitch, 0) / (notes.length || 1);
    return pitch < BASS_BELOW ? "quake" : pitch < TENOR_BELOW ? "cicada" : "air";
};

/** All the words of a part, each once through its lines. */
const wordsOf = (lines: SungLine[]): string =>
    lines
        .map(({ syllables }) => syllables.map(({ text, isHyphened }) => (isHyphened ? text : `${text} `)).join(""))
        .join(" ");

export const singScore = ({ bars, parts }: PlayedScore): SungPart[] => {
    const verses = bars.map(() => 1);
    for (const { bar, lyrics } of parts.flatMap(({ lines }) => lines.flat())) {
        if (lyrics.length > 1) verses[bar] = Math.max(verses[bar], ...lyrics.map(({ verse }) => verse));
    }
    const order = writtenOrder(
        bars.map(({ marks }) => marks),
        verses
    );
    let time = 0;
    const starts = order.map(({ measureIdx }) => {
        const start = time;
        time += bars[measureIdx].seconds;
        return start;
    });
    return parts.map(({ name, lines }) => {
        const sung = lines.map((line) => singLine(line, bars, order, starts)).filter(({ notes }) => notes.length);
        const words = wordsOf(sung);
        return { name, voice: voiceFor(sung), language: guessLyricsLanguage("", words), script: scriptOf(words), lines: sung };
    });
};

const field = (text: string) => text.replace(/[\t\r\n]+/g, " ");
const micros = (seconds: number) => Math.round(seconds * 1e6);

/** The parts as the plugin reads them: a line for each part, voice, note and syllable, its fields between tabs. */
export const asText = (name: string, parts: SungPart[]): string =>
    [
        `score\t${field(name)}`,
        ...parts.flatMap((part) => [
            `part\t${field(part.name)}\t${part.voice}\t${part.language}\t${part.script ?? ""}`,
            ...part.lines.flatMap(({ notes, syllables }) => [
                "line",
                ...notes.map(
                    ({ start, seconds, pitch, staccato }) =>
                        `note\t${micros(start)}\t${micros(start + seconds) - micros(start)}\t${pitch}\t${staccato ? 1 : 0}`
                ),
                ...syllables.map(({ time, text, isHyphened }) => `syllable\t${micros(time)}\t${isHyphened ? 1 : 0}\t${field(text)}`),
            ]),
        ]),
    ].join("\n");
