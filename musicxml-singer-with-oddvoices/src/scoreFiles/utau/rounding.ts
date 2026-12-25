import { endOf, type Song, type SongNote, TICKS_PER_WHOLE } from "./song";

const SIXTEENTH = TICKS_PER_WHOLE / 16;
const SIXTY_FOURTH = TICKS_PER_WHOLE / 64;
const THIRTY_SECOND_TRIPLET = TICKS_PER_WHOLE / 48;
/** Every time on either grid is a multiple of this, so the score can write it. */
const FINEST = TICKS_PER_WHOLE / 192;

/** The share of note starts and ends on the grid that makes a song one written on it, not timed by hand. */
const WRITTEN_ON_GRID = 0.95;

const isOnGrid = (time: number) => time % SIXTY_FOURTH === 0 || time % THIRTY_SECOND_TRIPLET === 0;
const toNearest = (time: number, step: number) => Math.round(time / step) * step;
const onGrid = (time: number) => (isOnGrid(time) ? time : toNearest(time, SIXTY_FOURTH));

/** The few notes off the grid move to its nearest 64th. */
const roundWritten = (notes: readonly SongNote[]): SongNote[] => {
    let from = 0;
    const starts = notes.map((note) => {
        const start = Math.max(onGrid(note.start), from);
        from = start + FINEST;
        return start;
    });
    return notes.map((note, i) => {
        const end = Math.min(Math.max(onGrid(endOf(note)), starts[i] + FINEST), starts[i + 1] ?? Infinity);
        return { ...note, start: starts[i], length: end - starts[i] };
    });
};

/**
 * A sixteenth for each note to start on: the nearest one, and where notes come faster than that, one each in order,
 * spread around where they were (isotonic regression on their distance from the last), so none is lost.
 */
const sixteenthsFor = (notes: readonly SongNote[]): number[] => {
    const pools: Array<{ sum: number; count: number }> = [];
    notes.forEach((note, i) => {
        let pool = { sum: Math.round(note.start / SIXTEENTH) - i, count: 1 };
        for (;;) {
            const before = pools[pools.length - 1];
            if (!before || before.sum / before.count <= pool.sum / pool.count) break;
            pools.pop();
            pool = { sum: before.sum + pool.sum, count: before.count + pool.count };
        }
        pools.push(pool);
    });
    return pools
        .flatMap(({ sum, count }) => Array<number>(count).fill(Math.round(sum / count)))
        .map((place, i) => Math.max(place, 0) + i);
};

const roundByHand = (notes: readonly SongNote[]): SongNote[] => {
    const starts = sixteenthsFor(notes).map((sixteenth) => sixteenth * SIXTEENTH);
    return notes.map((note, i) => {
        const next = notes[i + 1];
        const nextStart = starts[i + 1] ?? Infinity;
        // A gap too short to write is no rest: the note is held to the next one.
        const isHeld = next && next.start - endOf(note) < SIXTEENTH / 2;
        const end = isHeld ? nextStart : Math.min(toNearest(endOf(note), SIXTEENTH), nextStart);
        return { ...note, start: starts[i], length: Math.max(end - starts[i], SIXTEENTH) };
    });
};

/**
 * The song at times a score can show (openspec/changes/import-utau-projects, Decision 4). One written on a grid keeps
 * its times, but for the few notes off it. One timed by hand moves to sixteenths, in the score and the sound alike. No
 * note is lost and none overlap. Tracks must be one note at a time (`oneAtATime`).
 */
export const roundSong = (song: Song): Song => {
    const times = song.tracks.flatMap(({ notes }) => notes.flatMap((note) => [note.start, endOf(note)]));
    const written = times.filter(isOnGrid).length >= WRITTEN_ON_GRID * times.length;
    return {
        ...song,
        tracks: song.tracks.map((track) => ({
            ...track,
            notes: written ? roundWritten(track.notes) : roundByHand(track.notes),
        })),
        tempos: song.tempos.map((tempo) => ({
            ...tempo,
            at: written ? onGrid(tempo.at) : toNearest(tempo.at, SIXTEENTH),
        })),
    };
};
