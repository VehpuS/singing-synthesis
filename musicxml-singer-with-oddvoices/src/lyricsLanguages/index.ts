// Which language each word of a score is sung in, for the app and for the voices in MuseScore (openspec/changes/
// align-lyrics-languages, design Decision 1): the song's language, and a list of changes to it. A change is for words,
// bars or a whole part, in every part or some, and in every verse or one. Places are those of the written score, so a
// repeat needs one choice, and MuseScore and the app mean the same place by them.

import { type LyricsContext, scriptOf, wordLanguage } from "../sinsyInput/lyricsLanguage";

/** A place in the written score: the bar, from 0, and quarter notes from its start. */
export interface ScorePosition {
    bar: number;
    at: number;
}

/** A part of the score or, with `voice`, one of its voices; with `chordLevel`, one note of that voice's chords. */
export interface PartRef {
    /** Its place among the score's parts, from 0. */
    part: number;
    voice?: number;
    chordLevel?: number;
}

export type Place =
    | { kind: "part" }
    /** Whole bars, the last one included. */
    | { kind: "bars"; from: number; to: number }
    /** Words, by where they start, the last one included. */
    | { kind: "words"; from: ScorePosition; to: ScorePosition };

export interface LanguageChange {
    language: string;
    place: Place;
    /** Absent for every part. */
    parts?: PartRef[];
    /** From 1; absent for every verse. */
    verse?: number;
}

export interface LyricsLanguages {
    song: {
        language: string;
        /** Whether it is the app's guess, not the user's choice. */
        guessed: boolean;
    };
    changes: LanguageChange[];
}

/** A syllable of one part as it is sung, in the order sung. */
export interface PlacedSyllable extends ScorePosition {
    text: string;
    verse: number;
    /** Whether it goes on with the word of the syllable before. */
    continuesWord?: boolean;
    /** The language the score names for it (`xml:lang`). */
    xmlLang?: string;
}

export interface SyllableLanguage {
    language: string;
    /** The change that says so; absent where the song's language does. */
    change?: LanguageChange;
}

/** Closer than this, in quarter notes, is the same place: a third of a beat isn't a whole number in either program. */
const SAME_PLACE = 0.001;

export const comparePositions = (a: ScorePosition, b: ScorePosition): number =>
    a.bar - b.bar || (Math.abs(a.at - b.at) < SAME_PLACE ? 0 : a.at - b.at);

const SIZE = { words: 2, bars: 1, part: 0 } as const;

/** Whether `wider` holds all of `ref`: the same part, and the same voice and chord level where it names them. */
const holds = (wider: PartRef, ref: PartRef): boolean =>
    wider.part === ref.part &&
    (wider.voice === undefined || wider.voice === ref.voice) &&
    (wider.chordLevel === undefined || wider.chordLevel === ref.chordLevel);

/** Whether a change for `parts` (every part without it) is for this one. */
export const isForPart = (parts: readonly PartRef[] | undefined, ref: PartRef): boolean =>
    !parts || parts.some((wider) => holds(wider, ref));

const isInPlace = (place: Place, position: ScorePosition): boolean => {
    if (place.kind === "part") return true;
    if (place.kind === "bars") return place.from <= position.bar && position.bar <= place.to;
    return comparePositions(place.from, position) <= 0 && comparePositions(position, place.to) <= 0;
};

/** Which of two changes for the same syllable counts, more than 0 for the first: the smaller place, then named parts, then a named verse. */
const compareChanges = (a: LanguageChange, b: LanguageChange): number =>
    SIZE[a.place.kind] - SIZE[b.place.kind] ||
    Number(Boolean(a.parts)) - Number(Boolean(b.parts)) ||
    Number(a.verse !== undefined) - Number(b.verse !== undefined);

/** The change that says how a word is sung there, if any does. Of two alike, the later one. */
const changeAt = (
    changes: readonly LanguageChange[],
    ref: PartRef,
    verse: number,
    position: ScorePosition
): LanguageChange | undefined =>
    changes.reduce<LanguageChange | undefined>((best, change) => {
        const counts =
            isForPart(change.parts, ref) &&
            (change.verse === undefined || change.verse === verse) &&
            isInPlace(change.place, position);
        return counts && (!best || compareChanges(change, best) >= 0) ? change : best;
    }, undefined);

/**
 * The language of each syllable of one part. A word goes by where it starts, so one that crosses a bar line isn't split.
 * A word in another writing system than the lyrics around it is sung in that system's language (`wordLanguage`), unless
 * the user chose the word itself.
 */
export const languagesOf = (
    syllables: readonly PlacedSyllable[],
    ref: PartRef,
    { song, changes }: LyricsLanguages,
    /** What the whole score's lyrics are mostly written in, for the words in the song's language. */
    context: LyricsContext
): SyllableLanguage[] => {
    let start: PlacedSyllable | undefined;
    const deciding = syllables.map((syllable) => {
        if (!syllable.continuesWord || !start || start.verse !== syllable.verse) start = syllable;
        return changeAt(changes, ref, syllable.verse, start);
    });
    const texts = new Map<LanguageChange, string>();
    syllables.forEach(({ text }, i) => {
        const change = deciding[i];
        if (change) texts.set(change, `${texts.get(change) ?? ""} ${text}`);
    });
    return syllables.map(({ text, xmlLang }, i) => {
        const change = deciding[i];
        if (change?.place.kind === "words") return { language: change.language, change };
        const language = wordLanguage({
            syllable: text,
            xmlLang,
            baseLanguage: change?.language ?? song.language,
            // A change says what language its own words are in, whatever the rest is written in.
            context: change ? { script: scriptOf(texts.get(change) ?? ""), xmlLang: context.xmlLang } : context,
        });
        return { language, ...(change ? { change } : {}) };
    });
};

/** What a choice is for: a place, some parts or every part, and a verse or every verse. */
export type Target = Omit<LanguageChange, "language">;

/** The score a choice is made in. */
export interface ScoreShape {
    /** Every part that is sung. */
    parts: PartRef[];
    /** The verses it has. */
    verses: number[];
}

/** The score's parts that a change or a target is for. */
const partsOf = ({ parts }: Pick<Target, "parts">, score: ScoreShape): PartRef[] =>
    score.parts.filter((ref) => isForPart(parts, ref));

const samePart = (a: PartRef, b: PartRef) => holds(a, b) && holds(b, a);

const sameTargets = (a: LanguageChange, b: LanguageChange): boolean =>
    a.verse === b.verse &&
    (a.parts === b.parts ||
        Boolean(
            a.parts &&
            b.parts &&
            a.parts.length === b.parts.length &&
            a.parts.every((ref, i) => samePart(ref, b.parts![i]))
        ));

/** What is left of a place once another of its kind is cut out of it; words are taken out whole. */
const cut = (place: Place, out: Place): Place[] => {
    if (place.kind === "bars" && out.kind === "bars") {
        return [
            ...(place.from < out.from ? [{ ...place, to: Math.min(place.to, out.from - 1) }] : []),
            ...(place.to > out.to ? [{ ...place, from: Math.max(place.from, out.to + 1) }] : []),
        ];
    }
    return overlaps(place, out) ? [] : [place];
};

const startOf = (place: Place): ScorePosition =>
    place.kind === "part" ? { bar: -1, at: 0 } : place.kind === "bars" ? { bar: place.from, at: 0 } : place.from;

const endOf = (place: Place): ScorePosition =>
    place.kind === "part"
        ? { bar: Infinity, at: 0 }
        : place.kind === "bars"
          ? { bar: place.to, at: Infinity }
          : place.to;

const overlaps = (a: Place, b: Place): boolean =>
    comparePositions(startOf(a), endOf(b)) <= 0 && comparePositions(startOf(b), endOf(a)) <= 0;

/** Whether `place` lies in `around`. */
const isInside = (place: Place, around: Place): boolean =>
    comparePositions(startOf(around), startOf(place)) <= 0 && comparePositions(endOf(place), endOf(around)) <= 0;

/** Takes a target out of a change. It stays where its place, parts or verse go beyond the target. */
const without = (change: LanguageChange, target: Target, score: ScoreShape): LanguageChange[] => {
    if (!overlaps(change.place, target.place)) return [change];
    const parts = partsOf(change, score);
    const partsLeft = target.parts ? parts.filter((ref) => !isForPart(target.parts, ref)) : [];
    const versesLeft =
        target.verse === undefined
            ? []
            : (change.verse === undefined ? score.verses : [change.verse]).filter((verse) => verse !== target.verse);
    if (partsLeft.length === parts.length) return [change];
    if (change.verse !== undefined && target.verse !== undefined && change.verse !== target.verse) return [change];
    const inside: Place =
        change.place.kind === "bars" && target.place.kind === "bars"
            ? {
                  kind: "bars",
                  from: Math.max(change.place.from, target.place.from),
                  to: Math.min(change.place.to, target.place.to),
              }
            : change.place;
    return [
        ...cut(change.place, target.place).map((place) => ({ ...change, place })),
        ...(partsLeft.length ? [{ ...change, place: inside, parts: partsLeft }] : []),
        ...versesLeft.map((verse) => ({
            ...change,
            place: inside,
            verse,
            ...(partsLeft.length ? { parts: parts.filter((ref) => isForPart(target.parts, ref)) } : {}),
        })),
    ];
};

/** Whether everything a change is for is in the target. */
const isCovered = (change: LanguageChange, target: Target, score: ScoreShape): boolean =>
    (!target.parts || partsOf(change, score).every((ref) => isForPart(target.parts, ref))) &&
    (target.verse === undefined || change.verse === target.verse);

/** Changes in the order of the score, neighbouring bars that are alike as one. */
const tidy = (changes: LanguageChange[]): LanguageChange[] => {
    const sorted = changes
        .map((change, i) => ({ change, i }))
        .sort((a, b) => comparePositions(startOf(a.change.place), startOf(b.change.place)) || a.i - b.i)
        .map(({ change }) => change);
    const joined: LanguageChange[] = [];
    for (const change of sorted) {
        const before = joined.findIndex(
            ({ language, place }, i) =>
                language === change.language &&
                place.kind === "bars" &&
                change.place.kind === "bars" &&
                place.to + 1 === change.place.from &&
                sameTargets(joined[i], change)
        );
        if (before >= 0 && change.place.kind === "bars") {
            const place = joined[before].place as Extract<Place, { kind: "bars" }>;
            joined[before] = { ...joined[before], place: { ...place, to: change.place.to } };
        } else joined.push(change);
    }
    return joined;
};

/**
 * Has a target sung in a language. It replaces what was chosen for the same place before; smaller choices inside it stay
 * (`choicesInside`). The whole song, in every part and verse, is the song's language.
 */
export const choose = (
    languages: LyricsLanguages,
    target: Target,
    language: string,
    score: ScoreShape
): LyricsLanguages => {
    const { place, verse } = target;
    const parts = partsOf(target, score).length === score.parts.length ? undefined : target.parts;
    if (place.kind === "part" && !parts && verse === undefined) {
        return { ...languages, song: { language, guessed: false } };
    }
    const kept = languages.changes.flatMap((change) =>
        change.place.kind === place.kind && isCovered(change, { place, parts, verse }, score)
            ? cut(change.place, place).map((left) => ({ ...change, place: left }))
            : [change]
    );
    const chosen: LanguageChange = {
        language,
        place,
        ...(parts ? { parts } : {}),
        ...(verse === undefined ? {} : { verse }),
    };
    return { ...languages, changes: tidy([...kept, chosen]) };
};

/** Takes away what was chosen for a target and, unless `keepInside`, for anything smaller inside it. */
export const clearChoices = (
    languages: LyricsLanguages,
    target: Target,
    score: ScoreShape,
    keepInside = false
): LyricsLanguages => ({
    ...languages,
    changes: tidy(
        languages.changes.flatMap((change) =>
            change.place.kind === target.place.kind ||
            (!keepInside && SIZE[change.place.kind] > SIZE[target.place.kind])
                ? without(change, target, score)
                : [change]
        )
    ),
});

/** The smaller choices inside a target that another language there leaves as they are. */
export const choicesInside = (
    { changes }: LyricsLanguages,
    target: Target,
    language: string,
    score: ScoreShape
): LanguageChange[] =>
    changes.filter(
        (change) =>
            SIZE[change.place.kind] > SIZE[target.place.kind] &&
            change.language !== language &&
            isInside(change.place, target.place) &&
            isCovered(change, target, score)
    );
