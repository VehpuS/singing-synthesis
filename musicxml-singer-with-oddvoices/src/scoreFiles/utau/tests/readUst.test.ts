import { describe, expect, it } from "vitest";

import { songToMusicXml } from "..";
import { readUst } from "../readUst";
import { partsOf } from "./smallSongs";

type Values = Record<string, string | number>;
const section = (name: string, values: Values) =>
    [`[#${name}]`, ...Object.entries(values).map(([key, value]) => `${key}=${value}`)].join("\r\n");
/** A .ust as UTAU writes it: a version, settings, and one section a note. */
const ust = (notes: Values[], settings: Values = {}, before = section("VERSION", {}) + "\r\nUST Version1.2") =>
    [
        before,
        section("SETTING", { Tempo: "120.00", Tracks: 1, ProjectName: "Song", Mode2: "True", ...settings }),
        ...notes.map((values, i) =>
            section(String(i).padStart(4, "0"), { Length: 480, Lyric: "a", NoteNum: 60, PreUtterance: "", ...values })
        ),
        section("TRACKEND", {}),
        "",
    ].join("\r\n");
const read = (text: string, name = "song.ust") => readUst(new TextEncoder().encode(text), name);
const lyricsOf = ({ song }: ReturnType<typeof readUst>) => song.tracks[0].notes.map((note) => note.lyric);
/** The error a file ends in, which must come quickly. */
const errorOf = (open: () => unknown) => {
    const started = performance.now();
    let message = "none";
    try {
        open();
    } catch (error) {
        message = `${(error as Error).name}: ${(error as Error).message}`;
    }
    expect(performance.now() - started).toBeLessThan(1000);
    return message;
};
const DAMAGED = "ScoreFileError: “song.ust” looks like a UTAU song, but it's damaged. Save it again in UTAU.";
const TOO_LARGE = "ScoreFileError: “song.ust” is too large to open here.";

describe("readUst", () => {
    it("reads notes one after another, with rests between them", () => {
        const { song } = read(
            ust([
                { Lyric: "sa" },
                { Lyric: "R", Length: 240 },
                { Lyric: "ku", NoteNum: 62, Length: 960 },
                { Lyric: "" },
                { Lyric: "ra" },
            ])
        );
        expect(song.title).toBe("Song");
        expect(song.tracks).toEqual([
            {
                name: "Song",
                notes: [
                    { start: 0, length: 480, pitch: 60, lyric: "sa" },
                    { start: 720, length: 960, pitch: 62, lyric: "ku" },
                    { start: 2160, length: 480, pitch: 60, lyric: "ra" },
                ],
            },
        ]);
    });

    it("opens in the app's own reader", () => {
        const [part] = partsOf(songToMusicXml(read(ust([{ Lyric: "love" }, { Lyric: "me" }])).song));
        expect(part.splitParams.partName).toBe("Song");
        expect(part.output.lyrics).toBe("love me");
    });

    it("reads tempo changes on notes and rests, with a point or a comma", () => {
        const { song } = read(ust([{ Lyric: "a" }, { Lyric: "R", Tempo: "90,5" }, { Lyric: "a", Tempo: "140.00" }]));
        expect(song.tempos).toEqual([
            { at: 0, bpm: 120 },
            { at: 480, bpm: 90.5 },
            { at: 960, bpm: 140 },
        ]);
    });

    it("takes the first note's tempo when the settings have UTAU's 500,000", () => {
        const { song } = read(ust([{ Lyric: "a", Tempo: 100 }], { Tempo: "500000.00" }));
        expect(song.tempos).toEqual([{ at: 0, bpm: 100 }]);
        expect(read(ust([{ Lyric: "a" }], { Tempo: "" })).song.tempos).toEqual([{ at: 0, bpm: 120 }]);
    });

    it("names the part by the file when the song has no name", () => {
        expect(read(ust([{ Lyric: "a" }], { ProjectName: "" }), "my song.ust").song.tracks[0].name).toBe("my song");
    });

    it("leaves out the notes around a selection, which UTAU gives its plugins", () => {
        const text = ust([{ Lyric: "ka" }]);
        const around = section("PREV", { Length: 480, Lyric: "x", NoteNum: 60 });
        const { song } = read(
            text
                .replace("[#0000]", `${around}\r\n[#0000]`)
                .replace("[#TRACKEND]", `${around.replace("PREV", "NEXT")}\r\n[#TRACKEND]`)
        );
        expect(song.tracks[0].notes).toEqual([{ start: 0, length: 480, pitch: 60, lyric: "ka" }]);
    });

    it("drops the mark for a sound without its prefix", () => {
        expect(lyricsOf(read(ust([{ Lyric: "?か" }])))).toEqual(["か"]);
    });

    describe("encodings", () => {
        /** The file's bytes, with `か` where the text has "@". */
        const bytes = (text: string, ka: number[]) =>
            new Uint8Array([...text].flatMap((char) => (char === "@" ? ka : [char.charCodeAt(0)])));

        it("reads UTAU's own Shift-JIS", () => {
            expect(lyricsOf(readUst(bytes(ust([{ Lyric: "@" }]), [0x82, 0xa9]), "song.ust"))).toEqual(["か"]);
        });

        it("reads UTF-8, with or without a byte order mark", () => {
            expect(lyricsOf(read(ust([{ Lyric: "か" }])))).toEqual(["か"]);
            expect(lyricsOf(read("\ufeff" + ust([{ Lyric: "か" }])))).toEqual(["か"]);
        });

        it("follows the encoding the file names, and does without one the browser doesn't know", () => {
            const named = (charset: string) => section("VERSION", {}) + `\r\nUST Version2.0\r\nCharset=${charset}`;
            const gbk = bytes(ust([{ Lyric: "@" }], {}, named("GBK")), [0xc4, 0xe3]);
            expect(lyricsOf(readUst(gbk, "song.ust"))).toEqual(["你"]);
            expect(lyricsOf(read(ust([{ Lyric: "か" }], {}, named("x-nothing"))))).toEqual(["か"]);
        });
    });

    describe("what was left out", () => {
        const omitted = (values: Values, settings?: Values) => read(ust([{ Lyric: "a", ...values }], settings)).omitted;

        it("is nothing for what UTAU gives every note", () => {
            const usual = { PBS: "-40;0", PBW: 80, PBY: 0, PBM: ",", Velocity: 100, Intensity: 100, Modulation: 0 };
            expect(omitted({ ...usual, Flags: "g0B0H0P86", PitchBend: "0,0,0" })).toEqual([]);
        });

        it("is pitch bends, vibrato and expressions when a note has them", () => {
            expect(omitted({ PBY: "10,0" })).toEqual(["pitch_bends"]);
            expect(omitted({ Piches: "0,-12,-20" })).toEqual(["pitch_bends"]);
            expect(omitted({ VBR: "65,180,35,20,20,0,0" })).toEqual(["vibrato"]);
            expect(omitted({ VBR: "0,180,35,20,20,0,0" })).toEqual([]);
            expect(omitted({ Velocity: 80 })).toEqual(["expressions"]);
            expect(omitted({ Flags: "g-5" })).toEqual(["expressions"]);
            expect(omitted({}, { Flags: "B20" })).toEqual(["expressions"]);
            expect(omitted({ Modulation: 10, VBR: "50,1,1", PBY: "1" })).toEqual([
                "pitch_bends",
                "vibrato",
                "expressions",
            ]);
        });
    });

    describe("a damaged or hostile file", () => {
        it.each([
            ["a tempo of 0", { Tempo: 0 }],
            ["a pitch out of range", { NoteNum: 200 }],
            ["no pitch", { NoteNum: "" }],
            ["a negative length", { Length: -480 }],
            ["no length", { Length: "abc" }],
            ["an endless length", { Length: "Infinity" }],
        ])("says it is damaged for %s", (_, values: Values) => {
            expect(errorOf(() => read(ust([{ Lyric: "a", ...values }])))).toBe(DAMAGED);
        });

        it("says it is damaged for a file cut off inside a note", () => {
            const text = ust([{ Lyric: "a" }, { Lyric: "b" }]);
            expect(errorOf(() => read(text.slice(0, text.lastIndexOf("NoteNum"))))).toBe(DAMAGED);
        });

        it("opens with the notes it has when it is cut off between them", () => {
            const text = ust([{ Lyric: "a" }, { Lyric: "b" }]);
            expect(lyricsOf(read(text.slice(0, text.indexOf("[#0001]"))))).toEqual(["a"]);
        });

        it("says so when there is nothing to sing", () => {
            const none = "ScoreFileError: “song.ust” has no notes to sing.";
            expect(errorOf(() => read(ust([{ Lyric: "R" }])))).toBe(none);
            expect(errorOf(() => read("[#VERSION]"))).toBe(none);
        });

        it("refuses songs of more bars, notes or bytes than it can open", () => {
            expect(errorOf(() => read(ust([{ Lyric: "R", Length: 1e12 }, { Lyric: "a" }])))).toBe(TOO_LARGE);
            expect(errorOf(() => read(ust(Array(50_001).fill({ Lyric: "a", Length: 1 }))))).toBe(TOO_LARGE);
            expect(errorOf(() => readUst(new Uint8Array(25 * 1024 * 1024 + 1), "song.ust"))).toBe(TOO_LARGE);
        });
    });
});
