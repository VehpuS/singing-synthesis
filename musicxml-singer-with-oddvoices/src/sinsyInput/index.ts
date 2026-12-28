import type { MusicXmlNoteEvent } from "../musicXmlParsing/types";
import { NO_LYRICS_SYLLABLE, type SplitParams, splitHasNoLyrics } from "../oddVoiceJSON";
import { numberLyric } from "../oddVoiceJSON/lyricsHelpers";
import { TICKS_PER_SECOND } from "./constants";
import { DEFAULT_LYRICS_LANGUAGE, type LyricsContext, scriptOf, wordLanguage } from "./lyricsLanguage";
import { SINSY_LANGUAGES } from "../sinsy/sinsyDictionaries";

/** Whether a Sinsy language is sung with the English dictionary (`en`, `en-US`, ...): its syllables are cleaned to a-z. */
export const isEnglish = (language: string) => SINSY_LANGUAGES[language]?.dictionary === "en";

/**
 * Sinsy input for one split, as "uscore" text (openspec/changes/sinsy-wasm-engine, design Decision 1).
 *
 * Sinsy-NG reads one line per note or rest:
 *   voice <language>          (lyricsLanguage.ts; "en" unless the score says otherwise; again before a word in
 *                             another language, which Sinsy-NG sings from then on)
 *   note <ticks> <syllable> <midi pitch> <accent> <staccato> <tie> <slur> <syllabic>
 *   rest <ticks>
 * In a melisma (one syllable over several notes) every note carries the syllable, and the slur field says which part
 * of it the note sings (ecantorix.c, sinsy-languages 4.3 and L.13): {@link SLUR_BEGIN} on the first note (the start
 * and the vowel), {@link SLUR_HOLD} on the notes that hold it (the vowel alone, as eSpeak makes it), and
 * {@link SLUR_HOLD_CLOSE} on the last (the vowel and the end, so "love" closes on its "v" at the melisma's end).
 * The song is sung at {@link SINSY_TEMPO} bpm, so {@link TICKS_PER_SECOND} ticks are one second and the app's
 * own clock (seconds, with every tempo change already applied) maps straight onto ticks.
 */

export { SINSY_TEMPO, TICKS_PER_SECOND } from "./constants";

/** Slur fields of a melisma's notes (the same names in ecantorix.c). The first note: Sinsy's SLURTYPE_BEGIN. */
export const SLUR_BEGIN = 1;
/** A note that holds the syllable before it, on its vowel: Sinsy's SLURTYPE_END. */
export const SLUR_HOLD = 2;
/** The melisma's last note, which holds the vowel and closes the syllable: the app's own value. */
export const SLUR_HOLD_CLOSE = 3;

// The syllable as eSpeak reads it: a Hebrew letter's shin or sin dot and dagesh before its vowel point (`syllableForEspeak`).
const NOTE_LINE = (ticks: number, syllable: string, midi: number, isStaccato: boolean, slur: number) =>
    `note ${ticks} ${syllableForEspeak(syllable)} ${midi} 0 ${isStaccato ? 1 : 0} 0 ${slur} 0`;

/** A syllable a uscore starts on a note, and the language it is sung in. */
export interface UscoreSyllable {
    syllable: string;
    language: string;
}

/**
 * The syllables a uscore starts, in order, each with the language its `voice` line gives: one for each note that is not
 * a melisma's held note ({@link SLUR_HOLD}, {@link SLUR_HOLD_CLOSE}). Syllables are as eSpeak reads them (`NOTE_LINE`).
 */
export const syllablesOfUscore = (uscore: string): UscoreSyllable[] => {
    let language = DEFAULT_LYRICS_LANGUAGE;
    const out: UscoreSyllable[] = [];
    for (const line of uscore.split("\n")) {
        const fields = line.trim().split(/\s+/);
        if (fields[0] === "voice" && fields[1]) language = fields[1];
        else if (fields[0] === "note" && fields.length > 7) {
            const slur = Number(fields[7]);
            if (slur !== SLUR_HOLD && slur !== SLUR_HOLD_CLOSE) out.push({ syllable: fields[2], language });
        }
    }
    return out;
};

/** MIDI note number for a frequency, or undefined when there is no usable pitch. */
export const frequencyToMidi = (frequency: number | undefined): number | undefined => {
    if (!frequency || !Number.isFinite(frequency) || frequency <= 0) return undefined;
    const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
    return Math.min(127, Math.max(0, midi));
};

// A Hebrew letter and its points. Unicode puts a letter's vowel point before its dagesh and its shin or sin dot; eSpeak's
// Hebrew rules list them the other way round ("שׁ" then the vowel), and a letter they don't match is spelled out by name.
const HEBREW_LETTER_POINTS = /([\u05D0-\u05EA])([\u0591-\u05C7]+)/g;
const pointRank = (mark: string) => (mark === "\u05C1" || mark === "\u05C2" ? 0 : mark === "\u05BC" ? 1 : 2);
const pointsForEspeak = (_: string, letter: string, points: string) =>
    letter + [...points].sort((a, b) => pointRank(a) - pointRank(b)).join("");

/**
 * A syllable in the order eSpeak reads its marks: a Hebrew letter's shin or sin dot and dagesh come before its vowel
 * point, so "שָׁ" is sung "sha" instead of spelled out ("shin, Hebrew qamats, Hebrew shin dot"; sinsy-languages L.6).
 * Only the uscore takes this order: everywhere else the syllable stays as Unicode orders it (NFC).
 */
export const syllableForEspeak = (syllable: string) => syllable.replace(HEBREW_LETTER_POINTS, pointsForEspeak);

/**
 * A syllable as Sinsy should read it in `language`. English: lower-case, accents removed, only letters and apostrophes.
 * Any other language keeps its own letters and marks (accents, vowel points, tone marks), lower-cased where the
 * writing system has case.
 * (ecantorix.c once sang a syllable that starts with a capital louder; since sinsy-languages L.7 case doesn't change
 * how loud a syllable is.)
 * Spaces and hyphens would split the uscore line, so they go too ("ol-" and " der" become "ol" and "der").
 * A number alone stays: eSpeak reads it as its word in the language (sing-repeats-and-verses 3.1). Beside letters it goes,
 * since it numbers the verse there ("1. Praise").
 */
export const cleanSyllableForSinsy = (lyrics: string | undefined, language: string = DEFAULT_LYRICS_LANGUAGE): string =>
    numberLyric(lyrics) ??
    (isEnglish(language)
        ? (lyrics ?? "")
              .normalize("NFD")
              .toLowerCase()
              .replace(/[^a-z']/g, "")
        : (lyrics ?? "")
              .normalize("NFC")
              .toLowerCase()
              .replace(/[^\p{L}\p{M}']/gu, "")
    ).replace(/^'+|'+$/g, "");

/**
 * Edited lyrics as the syllables Sinsy sings, one for each note that starts a syllable. Syllables are separated by
 * spaces or hyphens, as in the lyrics the app shows ("ol der" or "ol-der").
 */
export const lyricsToSyllables = (lyrics: string): string[] => lyrics.split(/[\s-]+/).filter(Boolean);

type Line =
    | {
          kind: "note";
          ticks: number;
          syllable: string;
          midi: number;
          isStaccato: boolean;
          /** The language the note is sung in (`wordLanguage`). */
          language: string;
          /** Whether the note holds the syllable before it (a melisma), sung on that syllable's vowel. */
          holds?: boolean;
      }
    | { kind: "rest"; ticks: number };

type UscoreParams = {
    splitParams: Pick<SplitParams, "partIdx" | "voice" | "chordLevel">;
    noteEvents: MusicXmlNoteEvent[];
    /**
     * Lyrics the user wrote for the part, one syllable for each note that starts a syllable, in order. Replaces the
     * score's words. When there are fewer syllables than such notes, the last syllable is held over the notes left;
     * syllables beyond the last such note are not sung.
     */
    syllables?: string[];
    /** The Sinsy language the lyrics are sung in (lyricsLanguage.ts); English by default. */
    language?: string;
    /**
     * What the lyrics `language` was chosen for are mostly written in, so a word in another writing system, or one the
     * score tags with another language, is sung in its own language (`wordLanguage`). The split's own lyrics when
     * script is absent.
     */
    context?: LyricsContext;
    /**
     * The languages of single syllables, by the syllable's place among the notes that start one (0 for the first),
     * where they aren't what each word would get by itself (`wordLanguage`): what the user chose (lyricsLanguages/).
     */
    wordLanguages?: Readonly<Record<number, string>>;
};

/** One syllable Sinsy sings, as written, with the language it is sung in and the one it would get by itself. */
export interface SungSyllable {
    /** Its place among the notes that start a syllable (0 for the first): the key of `wordLanguages`. */
    index: number;
    /** The syllable as the lyrics write it. */
    text: string;
    /** The language it is sung in: the one `wordLanguages` gives it, or else `automatic`. */
    language: string;
    /** The language `wordLanguage` gives it: the lyrics' language, or the word's own. */
    automatic: string;
    /** The note it starts on. */
    note: MusicXmlNoteEvent;
}

const splitNotesOf = ({ splitParams, noteEvents }: Omit<UscoreParams, "syllables">) =>
    noteEvents
        .filter(
            (e) =>
                e.partIdx === splitParams.partIdx &&
                e.voice === splitParams.voice &&
                e.chordLevel === splitParams.chordLevel
        )
        .sort((a, b) => a.time - b.time);

const buildUscore = ({
    splitParams,
    noteEvents,
    syllables,
    language = DEFAULT_LYRICS_LANGUAGE,
    context: givenContext,
    wordLanguages = {},
}: UscoreParams) => {
    const splitNoteEvents = splitNotesOf({ splitParams, noteEvents });
    const noWords = splitHasNoLyrics(splitNoteEvents);
    const context = {
        ...givenContext,
        script:
            givenContext?.script ??
            scriptOf(syllables ? syllables.join(" ") : splitNoteEvents.map((e) => e.lyrics ?? "").join(" ")),
    };
    const languageOf = (syllable: string | undefined, xmlLang?: string) =>
        wordLanguage({ syllable: syllable ?? "", xmlLang, baseLanguage: language, context });
    // The user's syllables, taken in order by the notes that start a syllable (every note, in a wordless part), each
    // in its own language.
    const editedAutomatic = syllables?.map((syllable) => languageOf(syllable));
    const editedLanguages = editedAutomatic?.map((automatic, i) => wordLanguages[i] ?? automatic);
    const edited = syllables?.map((syllable, i) => cleanSyllableForSinsy(syllable, editedLanguages![i]));
    // Each syllable that starts a note, as written, for the word list in "Edit lyrics" (task 5.5).
    const sung: SungSyllable[] = [];
    let editedIdx = 0;
    let lastSyllable: string | undefined;
    let lastLanguage = language;
    let syllableStarts = 0;
    // The score's own syllables, as sung, when the part has words and none were edited.
    const scoreSyllables: string[] = [];

    const lines: Line[] = [];
    // Ticks are taken from the rounded running total, so rounding never adds up over a long part.
    let ticksSoFar = 0;
    const ticksUntil = (seconds: number) => Math.max(ticksSoFar, Math.round(seconds * TICKS_PER_SECOND));
    // The syllable being sung, for melismas, and its language; cleared by a rest.
    let heldSyllable: string | undefined;
    let heldLanguage = language;

    const addRest = (ticks: number) => {
        if (ticks <= 0) return;
        const previous = lines[lines.length - 1];
        if (previous?.kind === "rest") previous.ticks += ticks;
        else lines.push({ kind: "rest", ticks });
        ticksSoFar += ticks;
        heldSyllable = undefined;
    };

    for (const event of splitNoteEvents) {
        // A gap between the last event's end and this one's start is silence on the score's clock.
        addRest(ticksUntil(event.time) - ticksSoFar);
        const ticks = ticksUntil(event.time + (event.eventSeconds ?? 0)) - ticksSoFar;
        const midi = frequencyToMidi(event.frequency);
        if (event.isRest || midi === undefined) {
            addRest(ticks);
            continue;
        }
        if (ticks <= 0) continue;

        const isStaccato = Boolean(event.isStaccato);
        const previous = lines[lines.length - 1];
        const startsSyllable = noWords || event.lyricsChanged || heldSyllable === undefined;
        if (startsSyllable) syllableStarts += 1;
        if (edited && startsSyllable && (editedIdx < edited.length || lastSyllable === undefined)) {
            const syllableLanguage = editedLanguages![editedIdx] ?? language;
            if (editedIdx < edited.length)
                sung.push({
                    index: editedIdx,
                    text: syllables![editedIdx],
                    language: syllableLanguage,
                    automatic: editedAutomatic![editedIdx],
                    note: event,
                });
            const syllable = edited[editedIdx++] || NO_LYRICS_SYLLABLE;
            lines.push({ kind: "note", ticks, syllable, midi, isStaccato, language: syllableLanguage });
            heldSyllable = lastSyllable = syllable;
            heldLanguage = lastLanguage = syllableLanguage;
        } else if (edited) {
            // A note within a syllable, or past the user's last syllable: the syllable is held on its vowel.
            if (heldSyllable === undefined) {
                heldSyllable = lastSyllable ?? NO_LYRICS_SYLLABLE;
                heldLanguage = lastLanguage;
            }
            if (previous?.kind === "note" && previous.midi === midi && !previous.isStaccato) previous.ticks += ticks;
            else
                lines.push({
                    kind: "note",
                    ticks,
                    syllable: heldSyllable,
                    midi,
                    isStaccato,
                    language: heldLanguage,
                    holds: true,
                });
        } else if (noWords) {
            lines.push({ kind: "note", ticks, syllable: NO_LYRICS_SYLLABLE, midi, isStaccato, language });
            heldSyllable = NO_LYRICS_SYLLABLE;
            heldLanguage = language;
        } else if (event.lyricsChanged || heldSyllable === undefined) {
            // A new syllable, in its own language; a word with no letters left is sung on "ah" rather than left silent.
            const automatic = languageOf(event.lyrics, event.lyricsLang);
            const index = syllableStarts - 1;
            const syllableLanguage = wordLanguages[index] ?? automatic;
            sung.push({ index, text: event.lyrics ?? "", language: syllableLanguage, automatic, note: event });
            const syllable = cleanSyllableForSinsy(event.lyrics, syllableLanguage) || NO_LYRICS_SYLLABLE;
            lines.push({ kind: "note", ticks, syllable, midi, isStaccato, language: syllableLanguage });
            scoreSyllables.push(syllable);
            heldSyllable = syllable;
            heldLanguage = syllableLanguage;
        } else if (previous?.kind === "note" && previous.midi === midi && !previous.isStaccato) {
            // The same syllable on the same pitch: one longer note.
            previous.ticks += ticks;
        } else {
            lines.push({
                kind: "note",
                ticks,
                syllable: heldSyllable,
                midi,
                isStaccato,
                language: heldLanguage,
                holds: true,
            });
        }
        ticksSoFar += ticks;
    }

    // A `voice` line before each note whose language differs from the one being sung.
    // No newline after the last line: Sinsy-NG's reader reads past the end of an empty last line.
    const out = [`voice ${language}`];
    const languages = new Set<string>();
    let voice = language;
    const holds = (l: Line | undefined) => l?.kind === "note" && Boolean(l.holds);
    lines.forEach((l, i) => {
        if (l.kind === "rest") {
            out.push(`rest ${l.ticks}`);
            return;
        }
        languages.add(l.language);
        if (l.language !== voice) out.push(`voice ${(voice = l.language)}`);
        // A note followed by held notes starts a melisma; the last held note closes it.
        const next = holds(lines[i + 1]);
        const slur = l.holds ? (next ? SLUR_HOLD : SLUR_HOLD_CLOSE) : next ? SLUR_BEGIN : 0;
        out.push(NOTE_LINE(l.ticks, l.syllable, l.midi, l.isStaccato, slur));
    });
    return { text: out.join("\n"), syllableStarts, scoreSyllables, languages, sung };
};

/** The uscore text Sinsy sings for one split (part, voice and chord level) of the score. */
export const generateUscoreForSplit = (params: UscoreParams): string => buildUscore(params).text;

/**
 * How many syllables Sinsy sings in a split: one for each note that starts a syllable (every note of a wordless part).
 * Edited lyrics need this many syllables to cover the part.
 */
export const syllableCountForSplit = (params: Omit<UscoreParams, "syllables">): number =>
    buildUscore(params).syllableStarts;

/**
 * The score's own syllables as Sinsy sings them, one for each note that starts a syllable, in the lyrics' own writing
 * (`cleanSyllableForSinsy`); empty for a wordless part. Joined with spaces, they are lyrics that give the score's
 * syllables back (`lyricsToSyllables`).
 */
export const scoreSyllablesForSplit = (params: Omit<UscoreParams, "syllables">): string[] =>
    buildUscore(params).scoreSyllables;

/** Every language a split's notes are sung in, its words' own languages included (`wordLanguage`). */
export const languagesForSplit = (params: UscoreParams): string[] => [...buildUscore(params).languages];

/**
 * The syllables Sinsy sings in a split, one for each note that starts one, as written and with their languages
 * (sinsy-languages 5.5); empty for a wordless part. Edited syllables past the last such note are not sung, so not listed.
 */
export const sungSyllablesForSplit = (params: UscoreParams): SungSyllable[] => buildUscore(params).sung;
