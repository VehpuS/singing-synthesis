import { describe, expect, it } from "vitest";
import { roundSong } from "../rounding";
import { endOf, oneAtATime, type SongNote } from "../song";
import { inARow, songOf } from "./smallSongs";

const at = (start: number, length: number, lyric = "la"): SongNote => ({ start, length, pitch: 60, lyric });
const round = (notes: SongNote[]) => roundSong(songOf(notes)).tracks[0].notes;
const times = (notes: readonly SongNote[]) => notes.map((note) => [note.start, endOf(note)]);

/** Numbers from 0 to 1, the same ones every run. */
const numbers = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe("one note at a time", () => {
    it("cuts a note where the next starts, and keeps the longest of those that start together", () => {
        const notes = [at(480, 480, "c"), at(0, 960, "a"), at(480, 240, "b"), at(960, 0, "d"), at(960, 480, "e")];
        expect(oneAtATime(notes).map((n) => [n.lyric, n.start, endOf(n)])).toEqual([
            ["a", 0, 480],
            ["c", 480, 960],
            ["e", 960, 1440],
        ]);
    });
});

describe("a song written on a grid", () => {
    it("is unchanged, triplets and all", () => {
        const notes = inARow(
            [480, "a"],
            [160, "b"],
            [160, "c"],
            [160, "d"],
            [30, "e"],
            [450],
            [40, "f"],
            [40, "g"],
            [40, "h"]
        );
        expect(round(notes)).toEqual(notes);
    });

    it("has its few notes off the grid moved to the nearest 64th", () => {
        const notes = inARow(...Array.from({ length: 40 }, (): [number, string] => [240, "la"]));
        notes[10] = { ...notes[10], start: 2407, length: 233 };
        const rounded = round(notes);
        expect([rounded[10].start, endOf(rounded[10])]).toEqual([2400, 2640]);
        expect(rounded.filter((_, i) => i !== 10)).toEqual(notes.filter((_, i) => i !== 10));
    });
});

describe("a song timed by hand", () => {
    it("moves to sixteenths, with gaps too short to write closed", () => {
        // An off-beat start, a breath of 11 ticks, a rest of about an eighth.
        expect(times(round([at(7, 466), at(484, 233), at(955, 481)]))).toEqual([
            [0, 480],
            [480, 720],
            [960, 1440],
        ]);
    });

    it("gives notes faster than sixteenths one each, around where they were", () => {
        const notes = [at(3, 470), at(473, 41), at(514, 37), at(551, 43), at(594, 366), at(961, 477)];
        expect(round(notes).map((note) => note.start / 120)).toEqual([0, 3, 4, 5, 6, 8]);
    });

    it("loses no note and overlaps none, however it was timed", () => {
        const random = numbers(7);
        for (let song = 0; song < 200; song++) {
            let start = Math.floor(random() * 100);
            const notes = Array.from({ length: 30 }, () => {
                const length = 1 + Math.floor(random() ** 3 * 900);
                const note = at(start, length);
                start += length + (random() < 0.3 ? Math.floor(random() * 400) : 0);
                return note;
            });
            const rounded = round(notes);
            expect(rounded).toHaveLength(notes.length);
            rounded.forEach((note, i) => {
                expect(note.start % 120).toBe(0);
                expect(note.length).toBeGreaterThanOrEqual(120);
                expect(note.length % 120).toBe(0);
                expect(endOf(note)).toBeLessThanOrEqual(rounded[i + 1]?.start ?? Infinity);
            });
        }
    });

    it("moves its tempo changes to sixteenths too", () => {
        const song = songOf([at(7, 466), at(484, 233)], {
            tempos: [
                { at: 0, bpm: 90 },
                { at: 487, bpm: 100 },
            ],
        });
        expect(roundSong(song).tempos).toEqual([
            { at: 0, bpm: 90 },
            { at: 480, bpm: 100 },
        ]);
    });
});
