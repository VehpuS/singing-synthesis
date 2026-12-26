import { readScore, type ScorePart } from "../../../components/App/readScore";
import { EventType } from "../../../oddVoiceJSON/oddVoiceHelpers";
import { type Song, type SongNote } from "../song";

// Small songs written in a test, and what the app reads from the MusicXML they become.

/** Notes one after another from the start, each `[length, lyric, pitch]`; one with no lyric is a rest. */
export const inARow = (...items: Array<[length: number, lyric?: string, pitch?: number]>): SongNote[] => {
    let start = 0;
    return items.flatMap(([length, lyric, pitch = 60]) => {
        const note = { start, length, pitch, lyric: lyric ?? "" };
        start += length;
        return lyric === undefined ? [] : [note];
    });
};

/** A song of one track, in 4/4 at 120: 960 ticks a second. */
export const songOf = (notes: readonly SongNote[], rest: Partial<Song> = {}): Song => ({
    tracks: [{ name: "Voice", notes }],
    tempos: [{ at: 0, bpm: 120 }],
    timeSignatures: [{ bar: 0, beats: 4, beatType: 4 }],
    ...rest,
});

/** The parts the app reads from a score's text. */
export const partsOf = (xml: string): ScorePart[] => {
    const read = readScore("song.musicxml", xml);
    if ("error" in read) throw new Error(String(read.error));
    return read.parts;
};

const timesOf = (part: ScorePart, type: EventType) =>
    part.output.events.filter((e) => e.type === type).map((e) => e.time);
/** When each syllable starts, in seconds. */
export const startsOf = (part: ScorePart) => timesOf(part, EventType.NoteOn);
export const endsOf = (part: ScorePart) => timesOf(part, EventType.NoteOff);
/** The MIDI number of each new pitch the voice moves to. */
export const pitchesOf = (part: ScorePart) =>
    part.output.events
        .filter((e) => e.type === EventType.SetTargetFrequency)
        .map((e) => Math.round(69 + 12 * Math.log2(e.frequency / 440)))
        .filter((pitch, i, all) => pitch !== all[i - 1]);
