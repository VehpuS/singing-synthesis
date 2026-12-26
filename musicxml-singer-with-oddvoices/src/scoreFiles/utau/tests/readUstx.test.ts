import { describe, expect, it } from "vitest";

import { songToMusicXml } from "..";
import { readUstx } from "../readUstx";
import { partsOf } from "./smallSongs";

interface Note {
    at: number;
    lyric: string;
    /** More of the note's fields, as lines of YAML. */
    more?: string;
}
const note = ({ at, lyric, more = "" }: Note) => `
  - position: ${at}
    duration: 480
    tone: 60
    lyric: ${lyric}
    pitch:
      data:
      - {x: -40, y: 0, shape: io}
      - {x: 40, y: 0, shape: io}
      snap_first: true
    vibrato: {length: 0, period: 175, depth: 25, in: 10, out: 10, shift: 0, drift: 0, vol_link: 0}
    phoneme_expressions: []
    phoneme_overrides: []${more}`;
const part = (track: number, position: number, notes: Note[], more = "  curves: []") => `
- duration: 9600
  name: Part of ${track}
  comment: ""
  track_no: ${track}
  position: ${position}
  notes:${notes.map(note).join("") || " []"}
${more}`;
const track = (name: string, phonemizer = "OpenUtau.Core.DefaultPhonemizer", more = "") => `
- phonemizer: ${phonemizer}
  track_name: ${name}
  mute: false${more}`;
/** A .ustx as OpenUtau writes it, by version 0.6 on. */
const ustx = ({
    tracks = track("Lead"),
    parts = part(0, 0, [{ at: 0, lyric: "la" }]),
    waves = " []",
    header = `ustx_version: "0.9"
key: 7
time_signatures:
- {bar_position: 0, beat_per_bar: 3, beat_unit: 4}
- {bar_position: 2, beat_per_bar: 4, beat_unit: 4}
tempos:
- {position: 0, bpm: 98.5}
- {position: 960, bpm: 120}`,
} = {}) => `name: My song
comment: ""
${header}
expressions:
  dyn: {name: dynamics (curve), abbr: dyn, type: Curve}
tracks:${tracks || " []"}
voice_parts:${parts || " []"}
wave_parts:${waves}
`;
const read = (text: string) => readUstx(text, "song.ustx");
const lyricsOf = (text: string) => read(text).song.tracks.map(({ notes }) => notes.map(({ lyric }) => lyric));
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
const DAMAGED =
    "ScoreFileError: “song.ustx” looks like an OpenUtau project, but it's damaged. Save it again in OpenUtau.";
const TOO_LARGE = "ScoreFileError: “song.ustx” is too large to open here.";

describe("readUstx", () => {
    it("reads a project: its name, key, tempos, time signatures and notes", () => {
        expect(read(ustx()).song).toEqual({
            title: "My song",
            key: 7,
            tempos: [
                { at: 0, bpm: 98.5 },
                { at: 960, bpm: 120 },
            ],
            timeSignatures: [
                { bar: 0, beats: 3, beatType: 4 },
                { bar: 2, beats: 4, beatType: 4 },
            ],
            tracks: [{ name: "Lead", language: undefined, notes: [{ start: 0, length: 480, pitch: 60, lyric: "la" }] }],
        });
    });

    it("reads a project from before version 0.6, with one tempo and time signature", () => {
        const { song } = read(ustx({ header: "ustx_version: 0.5\nbpm: 90\nbeat_per_bar: 6\nbeat_unit: 8" }));
        expect(song.tempos).toEqual([{ at: 0, bpm: 90 }]);
        expect(song.timeSignatures).toEqual([{ bar: 0, beats: 6, beatType: 8 }]);
        const bare = read(ustx({ header: 'ustx_version: "0.4"' })).song;
        expect([bare.tempos, bare.timeSignatures, bare.key]).toEqual([
            [{ at: 0, bpm: 120 }],
            [{ bar: 0, beats: 4, beatType: 4 }],
            0,
        ]);
    });

    it("puts all of a track's parts in one, each at its own position", () => {
        const parts =
            part(1, 1920, [{ at: 0, lyric: "c" }]) +
            part(0, 0, [{ at: 480, lyric: "a" }]) +
            part(0, 3840, [{ at: 0, lyric: "b" }]);
        const { song } = read(ustx({ tracks: track("Lead") + track("Harmony"), parts }));
        expect(song.tracks.map(({ name, notes }) => [name, notes.map(({ start, lyric }) => [start, lyric])])).toEqual([
            [
                "Lead",
                [
                    [480, "a"],
                    [3840, "b"],
                ],
            ],
            ["Harmony", [[1920, "c"]]],
        ]);
    });

    it("opens in the app's own reader, muted tracks too and empty ones not", () => {
        const tracks = track("Lead") + track("Empty") + track("Muted").replace("mute: false", "mute: true");
        const parts =
            part(0, 0, [
                { at: 0, lyric: "summer" },
                { at: 480, lyric: "+" },
            ]) + part(2, 0, [{ at: 0, lyric: "ah" }]);
        const read = partsOf(songToMusicXml(readUstx(ustx({ tracks, parts }), "song.ustx").song));
        expect(read.map((part) => [part.splitParams.partName, part.output.lyrics])).toEqual([
            ["Lead", "sum mer"],
            ["Muted", "ah"],
        ]);
    });

    it("names a track without a name by its first part", () => {
        expect(read(ustx({ tracks: track('""') })).song.tracks[0].name).toBe("Part of 0");
    });

    it("cuts a note short where the next starts, across a track's parts", () => {
        const parts = part(0, 0, [{ at: 0, lyric: "a" }]) + part(0, 240, [{ at: 0, lyric: "b" }]);
        const [sung] = partsOf(songToMusicXml(read(ustx({ parts })).song));
        expect(sung.output.lyrics).toBe("a b");
    });

    it("leaves lyrics that look like something else in YAML as they were typed", () => {
        // As OpenUtau quotes them: a lone "-" would start a list.
        const typed = "no y true 12 1.0 0x10 null ~ 2026-12-26 + +~".split(" ");
        const parts = part(
            0,
            0,
            [...typed, "'-'", '"+"', "''"].map((lyric, i) => ({ at: i * 480, lyric }))
        );
        expect(lyricsOf(ustx({ parts }))).toEqual([[...typed, "-", "+", ""]]);
    });

    it("takes the lyrics' language from the phonemizer", () => {
        const languageOf = (name: string) => read(ustx({ tracks: track("Lead", name) })).song.tracks[0].language;
        const names = {
            "OpenUtau.Plugin.Builtin.JapanesePresampPhonemizer": "ja",
            "OpenUtau.Plugin.Builtin.ENtoJAPhonemizer": "en",
            "OpenUtau.Plugin.Builtin.EnglishCpVPhonemizerBETA": "en",
            "OpenUtau.Plugin.Builtin.ArpasingPlusPhonemizer": "en",
            "OpenUtau.Core.DiffSinger.DiffSingerChinesePhonemizer": "zh",
            "OpenUtau.Core.DiffSinger.DiffSingerJyutpingPhonemizer": "yue",
            "OpenUtau.Core.DiffSinger.DiffSingerRussianPhonemizer": "ru",
            "OpenUtau.Plugin.Builtin.KOtoJAPhonemizer": "ko",
            "OpenUtau.Plugin.Builtin.BrazilianPortugueseCVCPhonemizer": "pt-br",
            "OpenUtau.Core.DefaultPhonemizer": undefined,
            "OpenUtau.Core.DiffSinger.DiffSingerPhonemizer": undefined,
        };
        expect(Object.fromEntries(Object.keys(names).map((name) => [name, languageOf(name)]))).toEqual(names);
        expect(languageOf('""')).toBeUndefined();
    });

    describe("what was left out", () => {
        const omitted = (more: string, partMore?: string) =>
            read(ustx({ parts: part(0, 0, [{ at: 0, lyric: "a", more }], partMore) })).omitted;
        // The first of two keys would be refused, so each replaces the usual line.
        const changed = (from: string, to: string) => read(ustx().replace(from, to)).omitted;

        it("is nothing for what OpenUtau gives every note", () => {
            expect(read(ustx()).omitted).toEqual([]);
            expect(changed("x: -40, y: 0", "x: -40, y: -30")).toEqual([]);
            expect(omitted("", "  curves:\n  - {xs: [0, 5], ys: [0, 0], abbr: pitd}")).toEqual([]);
        });

        it("is what the notes, curves and other parts have", () => {
            expect(changed("x: 40, y: 0", "x: 40, y: 15")).toEqual(["pitch_bends"]);
            expect(changed("      snap_first", "      - {x: 90, y: 0, shape: io}\n      snap_first")).toEqual([
                "pitch_bends",
            ]);
            expect(omitted("", "  curves:\n  - {xs: [0, 5], ys: [0, -20], abbr: pitd}")).toEqual(["pitch_bends"]);
            expect(omitted("", "  curves:\n  - {xs: [0, 5], ys: [0, -20], abbr: dyn}")).toEqual(["expressions"]);
            expect(changed("vibrato: {length: 0", "vibrato: {length: 75")).toEqual(["vibrato"]);
            expect(
                changed("phoneme_expressions: []", "phoneme_expressions:\n    - {index: 0, abbr: vel, value: 81}")
            ).toEqual(["expressions"]);
            expect(read(ustx({ waves: "\n- {name: a.wav, track_no: 1, position: 0}" })).omitted).toEqual([
                "audio_tracks",
            ]);
        });
    });

    describe("a damaged or hostile file", () => {
        it.each([
            ["tempo 0", "bpm: 98.5", "bpm: 0"],
            ["a tempo that isn't a number", "bpm: 98.5", "bpm: fast"],
            ["a pitch out of range", "tone: 60", "tone: 128"],
            ["a pitch between two", "tone: 60", "tone: 60.5"],
            ["a negative length", "duration: 480", "duration: -1"],
            ["a note without a position", "  - position: 0", "  - place: 0"],
            ["an endless position", "  - position: 0", "  - position: .inf"],
            ["an impossible time signature", "beat_unit: 4", "beat_unit: 0"],
            ["no list of tracks", "tracks:", "trucks:"],
            ["text that isn't YAML", "voice_parts:", "voice_parts: ]["],
        ])("says it is damaged for %s", (_, from, to) => {
            expect(ustx()).toContain(from);
            expect(errorOf(() => read(ustx().replace(from, to)))).toBe(DAMAGED);
        });

        it("says it is damaged when cut off inside a note", () => {
            const text = ustx();
            expect(errorOf(() => read(text.slice(0, text.indexOf("tone:"))))).toBe(DAMAGED);
        });

        it("says so when there is nothing to sing", () => {
            const none = "ScoreFileError: “song.ustx” has no notes to sing.";
            expect(errorOf(() => read(ustx({ parts: "" })))).toBe(none);
            expect(errorOf(() => read(ustx({ tracks: "", parts: "" })))).toBe(none);
        });

        it("refuses aliases and deep nesting without following them", () => {
            const laughs = ["a: &a [x, x, x, x, x, x, x, x]"];
            for (let i = 1; i < 12; i++)
                laughs.push(
                    `a${i}: &a${i} [${Array(8)
                        .fill(`*a${i > 1 ? i - 1 : ""}`)
                        .join(", ")}]`
                );
            expect(errorOf(() => read(`${laughs.join("\n")}\n${ustx()}`))).toBe(DAMAGED);
            expect(errorOf(() => read(`deep: ${"[".repeat(100_000)}\n${ustx()}`))).toBe(DAMAGED);
        });

        it("refuses songs of more bars, tracks, notes, tempos or bytes than it can open", () => {
            const far = part(0, 1e12, [{ at: 0, lyric: "a" }]);
            expect(errorOf(() => read(ustx({ parts: far })))).toBe(TOO_LARGE);
            expect(errorOf(() => read(ustx({ tracks: track("T").repeat(65) })))).toBe(TOO_LARGE);
            const tempos = ustx().replace("- {position: 960, bpm: 120}", "- {position: 960, bpm: 120}\n".repeat(2_001));
            expect(errorOf(() => read(tempos))).toBe(TOO_LARGE);
            expect(errorOf(() => read("ustx_version: ".padEnd(25 * 1024 * 1024 + 1, "x")))).toBe(TOO_LARGE);
        });
    });
});
