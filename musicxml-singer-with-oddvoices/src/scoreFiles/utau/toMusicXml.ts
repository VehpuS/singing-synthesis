import { type Written, noteValues } from "./noteValues";
import {
    endOf,
    type Song,
    type SungNote,
    type Tempo,
    TICKS_PER_QUARTER,
    TICKS_PER_WHOLE,
    type TimeSignature,
} from "./song";

/** A track ready to write: its notes in order, none overlapping, with at most one syllable each. */
export interface SungTrack {
    name: string;
    notes: readonly SungNote[];
}

interface Bar extends Omit<TimeSignature, "bar"> {
    start: number;
    end: number;
    isNewSignature: boolean;
    /** The tempo changes at its start or inside it. */
    tempos: Tempo[];
    /** The tempo it starts with, unless one changes there. */
    tempoBefore?: number;
}

/** Average pitches below A3 are written in the bass clef. */
const BASS_CLEF_BELOW = 57;

const DEFAULT_SIGNATURE: Omit<TimeSignature, "bar"> = { beats: 4, beatType: 4 };
const DEFAULT_BPM = 120;

/** Sharps (or flats, below 0) in the major key on each tonic from C up. */
const FIFTHS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
/** The natural notes in order of fifths; seven further on, each comes back a semitone higher. */
const NATURALS = ["F", "C", "G", "D", "A", "E", "B"];
const PITCH_OF_F = 5;

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** Text without the control characters XML can't hold. */
const printable = (text: string): string =>
    // eslint-disable-next-line no-control-regex
    text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|\p{Surrogate}/gu, "");
const escaped = (text: string): string => printable(text).replace(/[&<>"]/g, (char) => ESCAPES[char]);

/** Bars up to the one the song ends in, each with its time signature and its tempos (in order of time). */
const barsUntil = (end: number, signatures: readonly TimeSignature[], tempos: readonly Tempo[]): Bar[] => {
    const bars: Bar[] = [];
    let current = DEFAULT_SIGNATURE;
    let nextTempo = 0;
    for (let start = 0; bars.length === 0 || start < end; start = bars[bars.length - 1].end) {
        const next = signatures.filter(({ bar }) => bar === bars.length).pop() ?? current;
        const isNewSignature = bars.length === 0 || next.beats !== current.beats || next.beatType !== current.beatType;
        const { beats, beatType } = next;
        current = { beats, beatType };
        const barEnd = start + (TICKS_PER_WHOLE * beats) / beatType;
        const first = nextTempo;
        while (nextTempo < tempos.length && tempos[nextTempo].at < barEnd) nextTempo++;
        bars.push({
            start,
            end: barEnd,
            beats,
            beatType,
            isNewSignature,
            tempos: tempos.slice(first, nextTempo),
            tempoBefore: tempos[first - 1]?.bpm,
        });
    }
    return bars;
};

/** The tempo from each time on, in order, starting at 0. */
const tempoChanges = (tempos: readonly Tempo[]): Tempo[] => {
    const byTime = new Map<number, Tempo>([[0, { at: 0, bpm: DEFAULT_BPM }]]);
    for (const { at, bpm } of [...tempos].sort((a, b) => a.at - b.at))
        byTime.set(Math.max(at, 0), { at: Math.max(at, 0), bpm });
    return [...byTime.values()].filter(({ bpm }, i, all) => bpm !== all[i - 1]?.bpm);
};

/** A pitch as the key spells it: F sharp in G major, G flat in D flat major. */
const pitchXml = (pitch: number, fifths: number): string => {
    // Counting in fifths from F, the twelve pitches a key uses run from four before its tonic to seven after it.
    let place = fifths - 3;
    while ((PITCH_OF_F + 7 * place - pitch) % 12 !== 0) place++;
    const step = NATURALS[((place % 7) + 7) % 7];
    const alter = Math.floor(place / 7);
    const octave = Math.floor((pitch - alter) / 12) - 1;
    return `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${octave}</octave></pitch>`;
};

const tempoXml = (bpm: number, isMarked: boolean): string => {
    // Every part carries every tempo, since the app reads each part's times from its own; only the first shows it.
    const mark = isMarked
        ? `<metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(bpm)}</per-minute></metronome>`
        : "<words/>";
    return `<direction placement="above"><direction-type>${mark}</direction-type><sound tempo="${bpm}"/></direction>`;
};

const lyricXml = ({ syllable }: SungNote): string => {
    if (!syllable) return "";
    const language = syllable.language ? ` xml:lang="${escaped(syllable.language)}"` : "";
    return (
        `<lyric number="1"><syllabic>${syllable.syllabic}</syllabic>` +
        `<text${language}>${escaped(syllable.text)}</text></lyric>`
    );
};

/** Where triplets begin and end among a bar's values: each group runs until it is back on the beat grid. */
const tupletMarks = (values: readonly Written[]): Map<Written, "start" | "stop"> => {
    const marks = new Map<Written, "start" | "stop">();
    let first: Written | undefined;
    for (const value of values) {
        if (value.triplet) first ??= value;
        if (first && endOf(value) % (TICKS_PER_WHOLE / 64) === 0) {
            if (value !== first) marks.set(first, "start").set(value, "stop");
            first = undefined;
        }
    }
    return marks;
};

const partXml = (id: string, { notes }: SungTrack, bars: Bar[], fifths: number, isFirst: boolean) => {
    const averagePitch = notes.reduce((sum, { pitch }) => sum + pitch, 0) / notes.length;
    const clef = averagePitch < BASS_CLEF_BELOW ? "<sign>F</sign><line>4</line>" : "<sign>G</sign><line>2</line>";
    let nextNote = 0;

    const barXml = (bar: Bar, i: number): string => {
        // What sounds in the bar, note or rest, cut where the tempo changes.
        const spans: Array<{ start: number; end: number; note?: SungNote }> = [];
        let at = bar.start;
        const add = (end: number, note?: SungNote) => {
            const cuts = bar.tempos.map((tempo) => tempo.at).filter((time) => time > at && time < end);
            for (const cut of [...cuts, end]) {
                if (cut > at) spans.push({ start: at, end: cut, note });
                at = Math.max(at, cut);
            }
        };
        while (nextNote < notes.length && notes[nextNote].start < bar.end) {
            const note = notes[nextNote];
            add(Math.max(note.start, bar.start));
            add(Math.min(endOf(note), bar.end), note);
            if (endOf(note) > bar.end) break;
            nextNote++;
        }
        const isEmpty = spans.length === 0;
        add(bar.end);
        const isWholeBarRest = isEmpty && spans.length === 1;

        const written = spans.map(({ start, end, note }) => ({
            note,
            values: noteValues(start - bar.start, end - bar.start),
        }));
        const marks = tupletMarks(written.flatMap(({ values }) => values));

        const valueXml = (value: Written, note: SungNote | undefined): string => {
            const { type, dotted, triplet, length } = value;
            const start = bar.start + value.start;
            const ties = note
                ? [...(start > note.start ? ["stop"] : []), ...(start + length < endOf(note) ? ["start"] : [])]
                : [];
            const mark = marks.get(value);
            const notations =
                ties.map((tie) => `<tied type="${tie}"/>`).join("") + (mark ? `<tuplet type="${mark}"/>` : "");
            return [
                "<note>",
                note ? pitchXml(note.pitch, fifths) : isWholeBarRest ? '<rest measure="yes"/>' : "<rest/>",
                `<duration>${length}</duration>`,
                ...ties.map((tie) => `<tie type="${tie}"/>`),
                "<voice>1</voice>",
                type && !isWholeBarRest ? `<type>${type}</type>${dotted ? "<dot/>" : ""}` : "",
                triplet
                    ? "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>"
                    : "",
                notations && `<notations>${notations}</notations>`,
                note && start === note.start ? lyricXml(note) : "",
                "</note>",
            ].join("");
        };

        const attributes = [
            i === 0 ? `<divisions>${TICKS_PER_QUARTER}</divisions><key><fifths>${fifths}</fifths></key>` : "",
            bar.isNewSignature ? `<time><beats>${bar.beats}</beats><beat-type>${bar.beatType}</beat-type></time>` : "",
            i === 0 ? `<clef>${clef}</clef>` : "",
        ].join("");
        // A bar the tempo changes inside starts with the tempo it has until then, for the parts read after this one.
        const changesInside = bar.tempoBefore !== undefined && bar.tempos.length > 0 && bar.tempos[0].at > bar.start;
        const content = [
            attributes && `<attributes>${attributes}</attributes>`,
            changesInside ? tempoXml(bar.tempoBefore!, false) : "",
        ];
        let nextTempo = 0;
        for (const { note, values } of written) {
            for (const value of isWholeBarRest ? [{ start: 0, length: bar.end - bar.start }] : values) {
                while (nextTempo < bar.tempos.length && bar.tempos[nextTempo].at <= bar.start + value.start) {
                    content.push(tempoXml(bar.tempos[nextTempo++].bpm, isFirst));
                }
                content.push(valueXml(value, note));
            }
        }
        return `<measure number="${i + 1}">${content.join("")}</measure>`;
    };
    return `<part id="${id}">\n${bars.map(barXml).join("\n")}\n</part>`;
};

/** Names for the parts: the tracks' own, numbered when they repeat. */
const partNames = (tracks: readonly SungTrack[]): string[] => {
    const used = new Set<string>();
    return tracks.map(({ name }) => {
        let unique = name;
        for (let n = 2; used.has(unique); n++) unique = `${name} ${n}`;
        used.add(unique);
        return unique;
    });
};

/**
 * The song as MusicXML text, one part a track (openspec/changes/import-utau-projects, Decision 3). Its notes keep their
 * times exactly: each is cut at bar lines and tempo changes and written as standard values, tied. Tracks with no notes
 * are left out.
 */
export const toMusicXml = (song: Omit<Song, "tracks"> & { tracks: readonly SungTrack[] }): string => {
    // A track with no name is called by its place in the file; the app shows no part without one.
    const tracks = song.tracks
        .map(({ name, notes }, i) => ({ name: printable(name).replace(/\s+/g, " ").trim() || `Track ${i + 1}`, notes }))
        .filter(({ notes }) => notes.length > 0);
    const end = Math.max(0, ...tracks.map(({ notes }) => endOf(notes[notes.length - 1])));
    const bars = barsUntil(end, song.timeSignatures, tempoChanges(song.tempos));
    const fifths = FIFTHS[song.key ?? 0] ?? 0;
    const title = song.title?.trim();
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<score-partwise version="3.1">',
        ...(title ? [`<work><work-title>${escaped(title)}</work-title></work>`] : []),
        "<part-list>",
        ...partNames(tracks).map(
            (name, i) => `<score-part id="P${i + 1}"><part-name>${escaped(name)}</part-name></score-part>`
        ),
        "</part-list>",
        ...tracks.map((track, i) => partXml(`P${i + 1}`, track, bars, fifths, i === 0)),
        "</score-partwise>",
        "",
    ].join("\n");
};
