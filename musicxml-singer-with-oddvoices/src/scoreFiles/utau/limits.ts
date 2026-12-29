import { MAX_INFLATED_SCORE_BYTES, SCORE_FILE_MESSAGES, ScoreFileError } from "../errors";
import { endOf, type Song, TICKS_PER_WHOLE } from "./song";

// What a song file may hold (openspec/changes/import-utau-projects, Decision 2), since one from the web can be hostile:
// a single note at a huge position would make millions of empty bars.

/** The most text a song file may have, the same as a score unpacked from .mxl. */
export const MAX_SONG_BYTES = MAX_INFLATED_SCORE_BYTES;
const MAX_TRACKS = 64;
const MAX_NOTES = 50_000;
const MAX_BARS = 2_000;
const MAX_TEMPOS = 2_000;
const TEMPO_RANGE = [10, 1_000] as const;
const BEAT_TYPES = [1, 2, 4, 8, 16, 32, 64];
const MAX_BEATS = 128;

/** The editor a song comes from, as messages name it. */
export type SongEditor = "UTAU" | "OpenUtau";

const isWithin = (value: number, [low, high]: readonly [number, number]) => value >= low && value <= high;
const isTime = (value: number) => Number.isFinite(value) && value >= 0;

export const isTempo = (bpm: number): boolean => isWithin(bpm, TEMPO_RANGE);

/** How many bars the song's notes take, or infinity past the limit. */
const barCount = ({ tracks, timeSignatures }: Song): number => {
    const end = tracks.reduce(
        (latest, { notes }) => notes.reduce((max, note) => Math.max(max, endOf(note)), latest),
        0
    );
    let length = TICKS_PER_WHOLE;
    let bars = 0;
    for (let start = 0; start < end; start += length) {
        if (bars >= MAX_BARS) return Infinity;
        const signature = timeSignatures.find(({ bar }) => bar === bars);
        if (signature) length = (TICKS_PER_WHOLE * signature.beats) / signature.beatType;
        bars++;
    }
    return bars;
};

/** The song, when the app can open it; otherwise throws the `ScoreFileError` that says why not. */
export const checkedSong = (song: Song, editor: SongEditor, fileName: string): Song => {
    const { tracks, tempos, timeSignatures, key } = song;
    const notes = tracks.reduce((sum, track) => sum + track.notes.length, 0);
    if (
        tracks.length > MAX_TRACKS ||
        notes > MAX_NOTES ||
        tempos.length > MAX_TEMPOS ||
        timeSignatures.length > MAX_BARS
    ) {
        throw new ScoreFileError(SCORE_FILE_MESSAGES.songTooLarge(fileName));
    }
    const isSound =
        tracks.every((track) =>
            track.notes.every(
                ({ start, length, pitch }) =>
                    isTime(start) && isTime(length) && Number.isInteger(pitch) && isWithin(pitch, [0, 127])
            )
        ) &&
        tempos.every(({ at, bpm }) => isTime(at) && isTempo(bpm)) &&
        timeSignatures.every(
            ({ bar, beats, beatType }) =>
                isTime(bar) &&
                Number.isInteger(beats) &&
                isWithin(beats, [1, MAX_BEATS]) &&
                BEAT_TYPES.includes(beatType)
        ) &&
        (key === undefined || (Number.isInteger(key) && isWithin(key, [0, 11])));
    if (!isSound) throw new ScoreFileError(SCORE_FILE_MESSAGES.damagedSong(fileName, editor));
    if (notes === 0) throw new ScoreFileError(SCORE_FILE_MESSAGES.noNotes(fileName));
    if (barCount(song) > MAX_BARS) throw new ScoreFileError(SCORE_FILE_MESSAGES.songTooLarge(fileName));
    return song;
};
