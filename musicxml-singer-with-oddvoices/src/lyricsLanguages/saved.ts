// The languages as MuseScore saves them in a score's properties (openspec/changes/align-lyrics-languages, design
// Decision 4), where the panel in MuseScore writes them (musescore-voices/addon). They are in the score file, and in a
// MusicXML export as a `<miscellaneous-field>`, so the app finds them in both.

import { SINSY_LANGUAGES } from "../sinsy/sinsyDictionaries";
import type { LanguageChange, LyricsLanguages, PartRef, Place, ScorePosition } from ".";

/** The property's name in MuseScore and in MusicXML. */
export const SAVED_LANGUAGES = "scoreSingerLanguages";

const VERSION = 1;

/** Bars from 0, and places in them in quarter notes. A part has its name too, to find it after parts are moved. */
interface SavedLanguages {
    version: typeof VERSION;
    /** Absent while the song's language is guessed. */
    song?: string;
    changes: Array<{
        language: string;
        bars?: [from: number, to: number];
        words?: [from: [bar: number, at: number], to: [bar: number, at: number]];
        parts?: Array<{ part: number; name: string; voice?: number }>;
        verse?: number;
    }>;
}

const isCount = (value: unknown, from = 0): value is number => Number.isInteger(value) && Number(value) >= from;
const isLanguage = (value: unknown): value is string =>
    typeof value === "string" && Object.keys(SINSY_LANGUAGES).includes(value);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const readPosition = (value: unknown): ScorePosition | undefined =>
    Array.isArray(value) && isCount(value[0]) && Number.isFinite(value[1]) && value[1] >= 0
        ? { bar: value[0], at: value[1] }
        : undefined;

const readPlace = ({ bars, words }: Record<string, unknown>): Place | undefined => {
    if (bars === undefined && words === undefined) return { kind: "part" };
    if (Array.isArray(bars) && isCount(bars[0]) && isCount(bars[1], bars[0])) {
        return { kind: "bars", from: bars[0], to: bars[1] };
    }
    if (!Array.isArray(words)) return undefined;
    const [from, to] = words.map(readPosition);
    return from && to ? { kind: "words", from, to } : undefined;
};

/** A saved part among the score's parts now: the one there, if it still has that name, or else the one that has it. */
const readPart = (value: unknown, partNames: readonly string[]): PartRef | undefined => {
    if (!isObject(value) || !isCount(value.part)) return undefined;
    const { part, name, voice } = value;
    const named = partNames[part] === name ? part : partNames.indexOf(String(name));
    const found = named >= 0 ? named : part;
    return found < partNames.length ? { part: found, ...(isCount(voice, 1) ? { voice } : {}) } : undefined;
};

/**
 * The languages saved in a score, or undefined where there are none that can be read. A change that makes no sense in
 * the score, such as one for a part it no longer has, is left out. `guess` is the song's language while none is chosen.
 */
export const readSavedLanguages = (
    text: string | undefined,
    partNames: readonly string[],
    guess: string
): LyricsLanguages | undefined => {
    if (!text) return undefined;
    let saved: unknown;
    try {
        saved = JSON.parse(text);
    } catch {
        return undefined;
    }
    if (!isObject(saved) || saved.version !== VERSION || !Array.isArray(saved.changes)) return undefined;
    const changes = saved.changes.flatMap((change: unknown): LanguageChange[] => {
        if (!isObject(change) || !isLanguage(change.language)) return [];
        const place = readPlace(change);
        const parts = Array.isArray(change.parts)
            ? change.parts.map((part) => readPart(part, partNames)).filter((ref): ref is PartRef => Boolean(ref))
            : undefined;
        if (!place || parts?.length === 0) return [];
        return [
            {
                language: change.language,
                place,
                ...(parts ? { parts } : {}),
                ...(isCount(change.verse, 1) ? { verse: change.verse } : {}),
            },
        ];
    });
    return {
        song: isLanguage(saved.song) ? { language: saved.song, guessed: false } : { language: guess, guessed: true },
        changes,
    };
};

/** The languages as they are saved, or an empty text where nothing was chosen. */
export const savedLanguages = ({ song, changes }: LyricsLanguages, partNames: readonly string[]): string => {
    if (song.guessed && !changes.length) return "";
    const saved: SavedLanguages = {
        version: VERSION,
        ...(song.guessed ? {} : { song: song.language }),
        changes: changes.map(({ language, place, parts, verse }) => ({
            language,
            ...(place.kind === "bars" ? { bars: [place.from, place.to] } : {}),
            ...(place.kind === "words"
                ? {
                      words: [
                          [place.from.bar, place.from.at],
                          [place.to.bar, place.to.at],
                      ],
                  }
                : {}),
            ...(parts
                ? {
                      parts: parts.map(({ part, voice }) => ({
                          part,
                          name: partNames[part] ?? "",
                          ...(voice === undefined ? {} : { voice }),
                      })),
                  }
                : {}),
            ...(verse === undefined ? {} : { verse }),
        })),
    };
    return JSON.stringify(saved);
};

/**
 * The languages after bars were added to the score or taken out. `newBar` gives each old bar's place now, or undefined
 * for one that is gone. A change whose bars are all gone goes with them.
 */
export const moveBars = (
    languages: LyricsLanguages,
    newBar: (bar: number) => number | undefined,
    barCount: number
): LyricsLanguages => {
    /** The nearest bar that is left, looking on from `bar` towards `end`. */
    const nearest = (bar: number, end: number): number | undefined => {
        const step = end >= bar ? 1 : -1;
        for (let i = bar; ; i += step) {
            const moved = newBar(i);
            if (moved !== undefined || i === end) return moved;
        }
    };
    const changes = languages.changes.flatMap((change): LanguageChange[] => {
        const { place } = change;
        if (place.kind === "part") return [change];
        const [first, last] = place.kind === "bars" ? [place.from, place.to] : [place.from.bar, place.to.bar];
        const end = Math.min(last, barCount - 1);
        if (first > end) return [];
        const from = nearest(first, end);
        const to = nearest(end, first);
        if (from === undefined || to === undefined) return [];
        if (place.kind === "bars") return [{ ...change, place: { kind: "bars", from, to } }];
        return [
            {
                ...change,
                place: {
                    kind: "words",
                    // Where the word's own bar is gone, the rest of its bars are meant whole.
                    from: { bar: from, at: newBar(first) === undefined ? 0 : place.from.at },
                    to: { bar: to, at: newBar(last) === undefined ? Number.MAX_SAFE_INTEGER : place.to.at },
                },
            },
        ];
    });
    return { ...languages, changes };
};
