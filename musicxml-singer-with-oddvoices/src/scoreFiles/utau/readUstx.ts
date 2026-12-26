import { FAILSAFE_SCHEMA, load } from "js-yaml";

import { SCORE_FILE_MESSAGES, ScoreFileError } from "../errors";
import { checkedSong, MAX_SONG_BYTES } from "./limits";
import { omittedIn } from "./omitted";
import type { ReadSong } from "./readUst";
import type { Song, SongNote } from "./song";

/** YAML as the failsafe schema gives it: every value is text, so the lyric "no" isn't false, nor "12" a number. */
type Yaml = string | Yaml[] | { [name: string]: Yaml } | null | undefined;

const MAX_DEPTH = 100;

const field = (value: Yaml, name: string): Yaml =>
    value && typeof value === "object" && !Array.isArray(value) ? value[name] : undefined;
const listOf = (value: Yaml): Yaml[] => (Array.isArray(value) ? value : []);
const textOf = (value: Yaml): string => (typeof value === "string" ? value : "");
/** A number, `missing` when the file doesn't give one, or NaN when what it gives isn't one. */
const numberOf = (value: Yaml, missing = NaN): number => {
    if (value === undefined || value === null) return missing;
    return typeof value === "string" && value.trim() ? Number(value) : NaN;
};

/** The languages phonemizers are named for, the first that fits: "ENtoJA" sings English with Japanese sounds. */
const PHONEMIZER_LANGUAGES: ReadonlyArray<[name: RegExp, language: string]> = [
    [/ENtoJA|English|Arpa|EnXSampa/i, "en"],
    [/EStoJA|Spanish/, "es"],
    [/FILtoJA|Filipino/, "fil"],
    [/KOtoJA|Korean/, "ko"],
    [/Cantonese|Jyutping|Yue/, "yue"],
    [/Chinese|Mandarin|Rhythmizer|PresampSample/, "zh"],
    [/Japanese|Voicevox/, "ja"],
    [/Russian/, "ru"],
    [/Ukrainian/, "uk"],
    [/BrazilianPortuguese/, "pt-br"],
    [/Portuguese/, "pt"],
    [/French/, "fr"],
    [/German/, "de"],
    [/Italian/, "it"],
    [/Polish/, "pl"],
    [/Turkish/, "tr"],
    [/Vietnamese/, "vi"],
    [/Thai/, "th"],
    [/Finnish/, "fi"],
];
const languageOf = (track: Yaml): string | undefined => {
    // "OpenUtau.Core.DiffSinger.DiffSingerRussianPhonemizer"
    const phonemizer = textOf(field(track, "phonemizer")).split(".").pop() ?? "";
    return PHONEMIZER_LANGUAGES.find(([name]) => name.test(phonemizer))?.[1];
};

/** Whether a note's pitch leaves the slide from the note before that OpenUtau gives every note. */
const isBent = (note: Yaml): boolean => {
    const points = listOf(field(field(note, "pitch"), "data"));
    return points.length > 2 || points.slice(1).some((point) => numberOf(field(point, "y"), 0) !== 0);
};
const hasVibrato = (note: Yaml): boolean => numberOf(field(field(note, "vibrato"), "length"), 0) > 0;
const hasExpressions = (note: Yaml): boolean => listOf(field(note, "phoneme_expressions")).length > 0;
const isDrawn = (curve: Yaml): boolean => listOf(field(curve, "ys")).some((y) => numberOf(y, 0) !== 0);
const isPitchCurve = (curve: Yaml): boolean => textOf(field(curve, "abbr")) === "pitd";

const parse = (text: string, fileName: string): Yaml => {
    let project: Yaml;
    try {
        project = load(text, { schema: FAILSAFE_SCHEMA, maxDepth: MAX_DEPTH, maxAliases: 0 }) as Yaml;
    } catch {
        project = undefined;
    }
    if (!Array.isArray(field(project, "tracks"))) {
        throw new ScoreFileError(SCORE_FILE_MESSAGES.damagedSong(fileName, "OpenUtau"));
    }
    return project;
};

/**
 * The song in an OpenUtau .ustx file's text (openspec/changes/import-utau-projects, Decisions 2 and 3): a track for each
 * of its tracks, with the notes of all the track's parts. Throws a `ScoreFileError` when it can't be opened.
 */
export const readUstx = (text: string, fileName: string): ReadSong => {
    if (text.length > MAX_SONG_BYTES) throw new ScoreFileError(SCORE_FILE_MESSAGES.songTooLarge(fileName));
    const project = parse(text, fileName);
    const parts = listOf(field(project, "voice_parts"));
    const notes = parts.flatMap((part) => listOf(field(part, "notes")));
    const curves = parts.flatMap((part) => [...listOf(field(part, "curves")), ...listOf(field(part, "masked_curves"))]);

    const tracks = listOf(field(project, "tracks")).map((track, i) => {
        const own = parts.filter((part) => numberOf(field(part, "track_no"), 0) === i);
        return {
            name: textOf(field(track, "track_name")).trim() || textOf(field(own[0], "name")).trim(),
            language: languageOf(track),
            notes: own.flatMap((part) => {
                const position = numberOf(field(part, "position"), 0);
                return listOf(field(part, "notes")).map((note): SongNote => ({
                    start: position + numberOf(field(note, "position")),
                    length: numberOf(field(note, "duration")),
                    pitch: numberOf(field(note, "tone")),
                    lyric: textOf(field(note, "lyric")),
                }));
            }),
        };
    });
    const tempos = listOf(field(project, "tempos")).map((tempo) => ({
        at: numberOf(field(tempo, "position"), 0),
        bpm: numberOf(field(tempo, "bpm")),
    }));
    const timeSignatures = listOf(field(project, "time_signatures")).map((signature) => ({
        bar: numberOf(field(signature, "bar_position"), 0),
        beats: numberOf(field(signature, "beat_per_bar")),
        beatType: numberOf(field(signature, "beat_unit")),
    }));
    const title = textOf(field(project, "name")).trim();
    const song: Song = {
        title: title === "New Project" ? undefined : title || undefined,
        tracks,
        // Before version 0.6 a project had one tempo and one time signature.
        tempos: tempos.length > 0 ? tempos : [{ at: 0, bpm: numberOf(field(project, "bpm"), 120) }],
        timeSignatures:
            timeSignatures.length > 0
                ? timeSignatures
                : [
                      {
                          bar: 0,
                          beats: numberOf(field(project, "beat_per_bar"), 4),
                          beatType: numberOf(field(project, "beat_unit"), 4),
                      },
                  ],
        key: numberOf(field(project, "key"), 0),
    };
    return {
        song: checkedSong(song, "OpenUtau", fileName),
        omitted: omittedIn({
            pitch_bends: notes.some(isBent) || curves.some((curve) => isPitchCurve(curve) && isDrawn(curve)),
            vibrato: notes.some(hasVibrato),
            expressions: notes.some(hasExpressions) || curves.some((curve) => !isPitchCurve(curve) && isDrawn(curve)),
            audio_tracks: listOf(field(project, "wave_parts")).length > 0,
        }),
    };
};
