import { describe, expect, it, vi } from "vitest";
import { songToMusicXml } from "..";
import type { Song, SongNote } from "../song";
import { endsOf, inARow, partsOf, pitchesOf, songOf, startsOf } from "./smallSongs";

vi.spyOn(console, "log").mockImplementation(() => {});

/** What a bar shows: "C4 quarter." for a dotted quarter, "rest eighth/3" for one in a triplet, "~" when tied on. */
const barsOf = (song: Song, part = 0): string[] => {
    const document = new DOMParser().parseFromString(songToMusicXml(song), "text/xml");
    return [...document.querySelectorAll("part")[part].querySelectorAll("measure")].map((bar) =>
        [...bar.querySelectorAll("note")]
            .map((note) => {
                const text = (name: string) => note.querySelector(name)?.textContent ?? "";
                const alter = { "1": "#", "-1": "b", "": "" }[text("alter")];
                const type = note.querySelector("rest[measure]") ? "bar" : text("type") || `${text("duration")} ticks`;
                return [
                    note.querySelector("rest") ? "rest" : `${text("step")}${alter}${text("octave")}`,
                    ` ${type}`,
                    note.querySelector("dot") ? "." : "",
                    note.querySelector("time-modification") ? "/3" : "",
                    note.querySelector('tie[type="start"]') ? "~" : "",
                ].join("");
            })
            .join(", ")
    );
};

/** Rhythms a beat grid and triplets can hold, each a whole number of sixteenths. */
const RHYTHMS = [
    [120],
    [240],
    [360],
    [480],
    [600],
    [840],
    [960],
    [2040],
    [30, 90],
    [60, 60],
    [90, 150],
    [210, 30],
    [30, 570],
    [160, 160, 160],
    [320, 160],
    [160, 320],
    [80, 80, 80],
    [80, 160],
    [40, 40, 40],
    [80, 40],
];

describe("a song read back from its MusicXML", () => {
    const notes = inARow(
        [480, "one", 60],
        [240, "two", 62],
        [720],
        [1680, "three", 65],
        [160, "four", 67],
        [80, "five", 58]
    );

    it("has every pitch, time and word", () => {
        const [part] = partsOf(songToMusicXml(songOf(notes)));
        expect(part.output.lyrics).toBe("one two three four five");
        expect(pitchesOf(part)).toEqual([60, 62, 65, 67, 58]);
        expect(startsOf(part)).toEqual(notes.map((note) => expect.closeTo(note.start / 960)));
        // It stops where the rest starts, and at the end.
        for (const { start, length } of [notes[1], notes[4]]) {
            expect(endsOf(part)).toContainEqual(expect.closeTo((start + length) / 960));
        }
        expect(part.sinsySyllableCount).toBe(5);
    });
});

describe("note values", () => {
    it("cuts notes at bar lines and ties them", () => {
        expect(barsOf(songOf(inARow([1440], [1440, "la"])))).toEqual(["rest half., C4 quarter~", "C4 half, rest half"]);
    });

    it("writes dots, and cuts what has no single value at the beat", () => {
        expect(barsOf(songOf(inARow([720, "a"], [240, "b"], [360, "c"], [120, "d"], [480, "e"])))).toEqual([
            "C4 quarter., C4 eighth, C4 eighth., C4 16th, C4 quarter",
        ]);
        expect(barsOf(songOf(inARow([1200, "a"], [720, "b"])))).toEqual(["C4 half~, C4 eighth, C4 quarter."]);
    });

    it("writes triplets, with their brackets", () => {
        const song = songOf(inARow([160, "a"], [160, "b"], [160, "c"], [320, "d"], [160, "e"], [960]));
        expect(barsOf(song)).toEqual(["C4 eighth/3, C4 eighth/3, C4 eighth/3, C4 quarter/3, C4 eighth/3, rest half"]);
        expect(songToMusicXml(song).match(/<tuplet type="\w+"/g)).toEqual([
            '<tuplet type="start"',
            '<tuplet type="stop"',
            '<tuplet type="start"',
            '<tuplet type="stop"',
        ]);
    });

    it("fills empty bars with whole-bar rests, the same number in every part", () => {
        const track = (...items: Parameters<typeof inARow>) => ({ name: "Voice", notes: inARow(...items) });
        const song = songOf([], { tracks: [track([1920], [1920], [480, "la"]), track([480, "la"])] });
        expect(barsOf(song, 0)).toEqual(["rest bar", "rest bar", "C4 quarter, rest half."]);
        expect(barsOf(song, 1)).toEqual(["C4 quarter, rest half.", "rest bar", "rest bar"]);
    });

    it("follows the time signatures", () => {
        const timeSignatures = [
            { bar: 0, beats: 3, beatType: 4 },
            { bar: 1, beats: 6, beatType: 8 },
            { bar: 2, beats: 2, beatType: 4 },
        ];
        const song = songOf(inARow([1440, "a"], [1440, "b"], [960, "c"], [960, "d"]), { timeSignatures });
        expect(barsOf(song)).toEqual(["C4 half.", "C4 half.", "C4 half", "C4 half"]);
        expect(songToMusicXml(song).match(/<beats>/g)).toHaveLength(3);
    });

    it("makes every bar add up, in values that match their durations", () => {
        const ticks: Record<string, number> = {
            whole: 1920,
            half: 960,
            quarter: 480,
            eighth: 240,
            "16th": 120,
            "32nd": 60,
            "64th": 30,
            "128th": 15,
        };
        let seed = 11;
        const pick = <T>(from: readonly T[]): T => from[(seed = (seed * 16807) % 2147483647) % from.length];
        for (let i = 0; i < 100; i++) {
            const lengths = Array.from({ length: 20 }, () => pick(RHYTHMS)).flat();
            const notes = inARow(
                ...lengths.map((length): [number, string?] => (pick([0, 1, 2, 3]) ? [length, "la"] : [length]))
            );
            const xml = songToMusicXml(
                songOf(notes, { timeSignatures: [{ bar: 0, beats: pick([2, 3, 4, 5]), beatType: 4 }] })
            );
            const document = new DOMParser().parseFromString(xml, "text/xml");
            const barLength = Number(document.querySelector("beats")!.textContent) * 480;
            for (const bar of document.querySelectorAll("measure")) {
                let sum = 0;
                for (const note of bar.querySelectorAll("note")) {
                    const duration = Number(note.querySelector("duration")!.textContent);
                    sum += duration;
                    const type = note.querySelector("type")?.textContent;
                    if (note.querySelector("rest[measure]")) continue;
                    // Every time here is on one of the two grids, so every value has a name.
                    const dot = note.querySelector("dot") ? 1.5 : 1;
                    const triplet = note.querySelector("time-modification") ? 2 / 3 : 1;
                    expect(ticks[type!] * dot * triplet).toBe(duration);
                }
                expect(sum).toBe(barLength);
            }
            expect(startsOf(partsOf(xml)[0])).toEqual(notes.map((note) => expect.closeTo(note.start / 960)));
        }
    });

    it("keeps times that no written value has", () => {
        const notes: SongNote[] = [
            ...inARow(...Array.from({ length: 30 }, (): [number, string] => [480, "la"])),
            // Three syllables divided over a 64th.
            { start: 14400, length: 30, pitch: 60, lyric: "beautiful" },
        ];
        const [part] = partsOf(songToMusicXml(songOf(notes)));
        expect(startsOf(part).slice(30)).toEqual([14400, 14410, 14420].map((time) => expect.closeTo(time / 960)));
    });
});

describe("tempo", () => {
    const tempos = [
        { at: 0, bpm: 120 },
        { at: 2400, bpm: 60 },
        { at: 3840, bpm: 120 },
    ];
    // Two beats at 120, then a note over the change to 60, one on it, and one after it is 120 again.
    const items: Parameters<typeof inARow> = [
        [1920, "a"],
        [960, "b"],
        [960, "c"],
        [480, "d"],
    ];
    const starts = [0, 2, 3.5, 5.5].map((time) => expect.closeTo(time));

    it("changes inside a note, which stays one syllable", () => {
        const song = songOf(inARow(...items), { tempos });
        expect(barsOf(song)[1]).toBe("C4 quarter~, C4 quarter, C4 half");
        const [part] = partsOf(songToMusicXml(song));
        expect(startsOf(part)).toEqual(starts);
        expect(endsOf(part).slice(-1)).toEqual([expect.closeTo(6)]);
    });

    it("is the same in every part, and shown in the first", () => {
        const tracks = ["Soprano", "Alto"].map((name) => ({ name, notes: inARow(...items) }));
        const xml = songToMusicXml(songOf([], { tracks, tempos }));
        expect(partsOf(xml).map(startsOf)).toEqual([starts, starts]);
        expect(xml.match(/<per-minute>/g)).toHaveLength(3);
    });

    it("is 120 when the file gives none, and may be a fraction", () => {
        const at = (list: Song["tempos"]) =>
            partsOf(songToMusicXml(songOf(inARow([480, "a"], [480, "b"]), { tempos: list })));
        expect(startsOf(at([])[0])[1]).toBeCloseTo(0.5);
        expect(startsOf(at([{ at: 0, bpm: 128.5 }])[0])[1]).toBeCloseTo(60 / 128.5);
    });
});

describe("how it looks", () => {
    const scale = (key: number | undefined, ...pitches: number[]) =>
        barsOf(songOf(inARow(...pitches.map((pitch): [number, string, number] => [480, "la", pitch])), { key }))
            .join(", ")
            .replace(/ quarter/g, "");

    it("spells pitches as the key does", () => {
        expect(scale(undefined, 61, 63, 66, 68)).toBe("C#4, Eb4, F#4, Ab4");
        expect(scale(9, 61, 66, 68, 70)).toBe("C#4, F#4, G#4, Bb4".replace("Bb4", "A#4"));
        expect(scale(1, 60, 61, 66, 70)).toBe("C4, Db4, Gb4, Bb4");
        expect(scale(6, 65, 66, 60, 71)).toBe("E#4, F#4, B#3, B4");
    });

    it("writes the key", () => {
        const fifths = (key?: number) =>
            /<fifths>(-?\d+)</.exec(songToMusicXml(songOf(inARow([480, "la"]), { key })))?.[1];
        expect([undefined, 7, 5, 1, 6].map(fifths)).toEqual(["0", "1", "-1", "-5", "6"]);
    });

    it("gives low parts the bass clef", () => {
        const sign = (pitch: number) => /<sign>(\w)</.exec(songToMusicXml(songOf(inARow([480, "la", pitch]))))?.[1];
        expect([45, 56, 57, 72].map(sign)).toEqual(["F", "F", "G", "G"]);
    });
});

describe("names and text", () => {
    it("names every part, each its own", () => {
        const names = ["Verse", "", "Verse", "  ", "Tom & <Jerry>", "Verse 2", "\u0007"];
        const tracks = names.map((name) => ({ name, notes: inARow([480, "la"]) }));
        const document = new DOMParser().parseFromString(songToMusicXml(songOf([], { tracks })), "text/xml");
        expect([...document.querySelectorAll("part-name")].map((name) => name.textContent)).toEqual([
            "Verse",
            "Track 2",
            "Verse 2",
            "Track 4",
            "Tom & <Jerry>",
            "Verse 2 2",
            "Track 7",
        ]);
        expect(partsOf(songToMusicXml(songOf([], { tracks })))).toHaveLength(names.length);
    });

    it("leaves out tracks with no notes, and calls one with no name by its place", () => {
        const tracks = [
            { name: "Empty", notes: [] },
            { name: "", notes: inARow([480, "la"]) },
        ];
        const xml = songToMusicXml(songOf([], { tracks }));
        expect(partsOf(xml)).toHaveLength(1);
        expect(xml).toContain("<part-name>Track 2</part-name>");
    });

    it("escapes words and the title", () => {
        const xml = songToMusicXml(
            songOf(inARow([480, "<you>"], [480, "R&B"], [480, "\u0001la"]), { title: "Me & <you>" })
        );
        const document = new DOMParser().parseFromString(xml, "text/xml");
        expect(document.querySelector("parsererror")).toBeNull();
        expect(document.querySelector("work-title")?.textContent).toBe("Me & <you>");
        expect([...document.querySelectorAll("lyric text")].map((text) => text.textContent)).toEqual([
            "<you>",
            "R&B",
            "la",
        ]);
    });
});
