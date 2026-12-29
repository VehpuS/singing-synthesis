import { SCORE_FILE_MESSAGES, ScoreFileError } from "../errors";
import { checkedSong, isTempo, MAX_SONG_BYTES } from "./limits";
import { type Omitted, omittedIn } from "./omitted";
import type { Song, SongNote, Tempo } from "./song";

export interface ReadSong {
    song: Song;
    omitted: Omitted[];
}

/** A section of the file ("[#0012]") and its "name=value" lines. */
interface Section {
    name: string;
    values: Map<string, string>;
}

const DEFAULT_BPM = 120;
/** A rest's lyric. UTAU also leaves it empty. */
const REST = /^r?$/i;

/** Decodes a file with the encoding it names, or as UTF-8 when that fits, or as UTAU's own Shift-JIS. */
const decode = (bytes: Uint8Array): string => {
    // Every encoding a .ust has writes these letters as ASCII does.
    const start = new TextDecoder("latin1").decode(bytes.subarray(0, 4096));
    const named = /^Charset=\s*([\w-]+)/im.exec(start)?.[1];
    for (const [encoding, fatal] of [
        [named, false],
        ["utf-8", true],
        ["shift_jis", false],
    ] as const) {
        try {
            if (encoding) return new TextDecoder(encoding, { fatal }).decode(bytes);
        } catch {
            // An encoding the browser doesn't know, or bytes that aren't UTF-8.
        }
    }
    return new TextDecoder().decode(bytes);
};

const sectionsOf = (text: string): Section[] => {
    const sections: Section[] = [];
    for (const line of text.split(/\r\n|\n|\r/)) {
        const header = /^\[#(\w+)\]/.exec(line.trim());
        if (header) sections.push({ name: header[1].toUpperCase(), values: new Map() });
        const equals = line.indexOf("=");
        if (!header && equals > 0)
            sections[sections.length - 1]?.values.set(line.slice(0, equals).trim(), line.slice(equals + 1));
    }
    return sections;
};

/** A number as UTAU writes it, with a comma for the point on some computers. */
const toNumber = (value: string | undefined): number => (value?.trim() ? Number(value.trim().replace(",", ".")) : NaN);
const numbersIn = (value = ""): number[] => value.split(/[,;]/).map(Number);

/** Whether a note is bent, beyond the slide from the note before that UTAU gives by itself. */
const isBent = ({ values }: Section): boolean =>
    ["PBY", "PitchBend", "Pitches", "Piches"].some((name) => numbersIn(values.get(name)).some(Boolean));
const hasVibrato = ({ values }: Section): boolean => numbersIn(values.get("VBR"))[0] > 0;
/** Whether flags ("g-5B20") change the sound: all but those at 0, and "P", which evens out the volume. */
const hasFlags = ({ values }: Section): boolean => /[a-oq-z]\+?-?0*[1-9]/i.test(values.get("Flags") ?? "");
const hasExpressions = (section: Section): boolean =>
    hasFlags(section) ||
    [
        ["Velocity", 100],
        ["Intensity", 100],
        ["Modulation", 0],
        ["Moduration", 0],
    ].some(([name, usual]) => {
        const value = toNumber(section.values.get(String(name)));
        return !Number.isNaN(value) && value !== usual;
    });

/**
 * The song in a UTAU .ust file's bytes (openspec/changes/import-utau-projects, Decision 2): one track, in the order of
 * its sections. Throws a `ScoreFileError` when it can't be opened.
 */
export const readUst = (bytes: Uint8Array, fileName: string): ReadSong => {
    if (bytes.length > MAX_SONG_BYTES) throw new ScoreFileError(SCORE_FILE_MESSAGES.songTooLarge(fileName));
    const sections = sectionsOf(decode(bytes));
    const settings = sections.find(({ name }) => name === "SETTING");
    // "[#PREV]" and "[#NEXT]" are the notes around a selection, which UTAU gives its plugins.
    const items = sections.filter(({ name }) => /^\d+$/.test(name));

    const notes: SongNote[] = [];
    const tempos: Tempo[] = [];
    let at = 0;
    for (const { values } of items) {
        const bpm = toNumber(values.get("Tempo"));
        if (!Number.isNaN(bpm)) tempos.push({ at, bpm });
        const length = toNumber(values.get("Length"));
        // "?" asks UTAU for the sound as written, without the voicebank's prefix.
        const lyric = (values.get("Lyric") ?? "").trim().replace(/^\?/, "");
        if (!REST.test(lyric)) notes.push({ start: at, length, pitch: toNumber(values.get("NoteNum")), lyric });
        at += length;
    }
    // UTAU sometimes writes a tempo of 500,000 there, and the real one on the first note.
    const first = toNumber(settings?.values.get("Tempo"));
    if (tempos[0]?.at !== 0 || isTempo(first))
        tempos.unshift({ at: 0, bpm: Number.isNaN(first) ? DEFAULT_BPM : first });

    const title = settings?.values.get("ProjectName")?.trim() || undefined;
    const sung = items.filter(({ values }) => !REST.test((values.get("Lyric") ?? "").trim()));
    const song: Song = {
        title,
        tracks: [{ name: title ?? fileName.replace(/\.\w+$/, ""), notes }],
        tempos,
        timeSignatures: [],
    };
    return {
        song: checkedSong(song, "UTAU", fileName),
        omitted: omittedIn({
            pitch_bends: sung.some(isBent),
            vibrato: sung.some(hasVibrato),
            expressions: sung.some(hasExpressions) || (settings !== undefined && hasFlags(settings)),
            audio_tracks: false,
        }),
    };
};
