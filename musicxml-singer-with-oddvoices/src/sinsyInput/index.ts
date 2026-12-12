import type { MusicXmlNoteEvent } from "../musicXmlParsing/types";
import { NO_LYRICS_SYLLABLE, type SplitParams, splitHasNoLyrics } from "../oddVoiceJSON";
import { TICKS_PER_SECOND } from "./constants";
import { DEFAULT_LYRICS_LANGUAGE } from "./lyricsLanguage";
import { SINSY_LANGUAGES } from "../sinsy/sinsyDictionaries";

/** English in any accent: its syllables are cleaned and its melismas guessed from English spelling. */
/** Whether a Sinsy language is sung with the English dictionary (`en`, `en-US`, ...). */
export const isEnglish = (language: string) => SINSY_LANGUAGES[language]?.dictionary === "en";

// Vowel letters of alphabets that write every vowel, after NFD (marks follow their letter).
const ALPHABET_VOWEL_GROUP = /(?:[aeiouyæøœɛɔəаеёиоуыэюяіїєўαεηιουω]\p{M}*)+/giu;

/**
 * Sinsy input for one split, as "uscore" text (openspec/changes/sinsy-wasm-engine, design Decision 1).
 *
 * Sinsy-NG reads one line per note or rest:
 *   voice <language>          (lyricsLanguage.ts; "en" unless the score says otherwise)
 *   note <ticks> <syllable> <midi pitch> <accent> <staccato> <tie> <slur> <syllabic>
 *   rest <ticks>
 * The song is sung at {@link SINSY_TEMPO} bpm, so {@link TICKS_PER_SECOND} ticks are one second and the app's
 * own clock (seconds, with every tempo change already applied) maps straight onto ticks.
 */

export { SINSY_TEMPO, TICKS_PER_SECOND } from "./constants";

const NOTE_LINE = (ticks: number, syllable: string, midi: number, isStaccato: boolean) =>
    `note ${ticks} ${syllable} ${midi} 0 ${isStaccato ? 1 : 0} 0 0 0`;

/** MIDI note number for a frequency, or undefined when there is no usable pitch. */
export const frequencyToMidi = (frequency: number | undefined): number | undefined => {
    if (!frequency || !Number.isFinite(frequency) || frequency <= 0) return undefined;
    const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
    return Math.min(127, Math.max(0, midi));
};

/**
 * A syllable as Sinsy should read it in `language`. English: lower-case, accents removed, only letters and apostrophes.
 * Any other language keeps its own letters and marks (accents, vowel points, tone marks), lower-cased where the
 * writing system has case.
 * Lower case matters: ecantorix.c sings a syllable that starts with a capital about 2.4 times louder.
 * Spaces and hyphens would split the uscore line, so they go too ("ol-" and " der" become "ol" and "der").
 */
export const cleanSyllableForSinsy = (lyrics: string | undefined, language: string = DEFAULT_LYRICS_LANGUAGE): string =>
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
 * The vowel to sing on the later notes of a melisma, from the syllable being held. It is a guess from the spelling
 * ("love" gives "oh"), since only espeak knows the pronunciation.
 *
 * Sinsy-NG's tie does not help here: it joins the tied notes into one note at the last note's pitch, so a melisma
 * over different pitches would lose its tune. Each later note is sung instead on a vowel with no consonant, which
 * sounds like the syllable held across the notes.
 */
export const sustainedVowelFor = (syllable: string, language: string = DEFAULT_LYRICS_LANGUAGE): string => {
    if (!isEnglish(language)) return sustainedSyllableFor(syllable);
    const letters = syllable.replace(/'/g, "");
    if (/igh|^[^aeiou]*y$|^i$|ie$/.test(letters)) return "eye";
    // A silent final "e" ("love", "time") is not the vowel being held.
    const withoutSilentE = letters.replace(/([^aeiou])e$/, "$1");
    const vowels = (/[aeiou]/.test(withoutSilentE) ? withoutSilentE : letters).match(/[aeiou]+y?/g);
    const group = vowels?.[vowels.length - 1];
    if (!group) return NO_LYRICS_SYLLABLE;
    if (/^(ai|ay|ei|ey)$/.test(group)) return "ay";
    if (/^(ee|ea|ie|i|y)$/.test(group)) return "ee";
    if (/^(oo|ou|u|ue|ew)$/.test(group)) return "oo";
    if (group.startsWith("o")) return "oh";
    if (group.startsWith("e")) return "eh";
    return NO_LYRICS_SYLLABLE;
};

/**
 * Edited lyrics as the syllables Sinsy sings, one for each note that starts a syllable. Syllables are separated by
 * spaces or hyphens, as in the lyrics the app shows ("ol der" or "ol-der").
 */
export const lyricsToSyllables = (lyrics: string): string[] => lyrics.split(/[\s-]+/).filter(Boolean);

/**
 * The later notes of a melisma outside English: the last vowel letters of the syllable in alphabets that write every
 * vowel (Spanish "can" gives "a", Russian "сня" gives "я", Vietnamese "bạn" gives "ạ"), and otherwise the syllable
 * itself, sung again. sinsy-languages task 4.3 is to take the vowel from eSpeak's phonemes instead.
 */
const sustainedSyllableFor = (syllable: string): string => {
    const groups = syllable.normalize("NFD").match(ALPHABET_VOWEL_GROUP);
    return groups ? groups[groups.length - 1].normalize("NFC") : syllable || NO_LYRICS_SYLLABLE;
};

type Line =
    | {
          kind: "note";
          ticks: number;
          syllable: string;
          midi: number;
          isStaccato: boolean;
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
};

const splitNotesOf = ({ splitParams, noteEvents }: Omit<UscoreParams, "syllables">) =>
    noteEvents
        .filter(
            (e) =>
                e.partIdx === splitParams.partIdx &&
                e.voice === splitParams.voice &&
                e.chordLevel === splitParams.chordLevel
        )
        .sort((a, b) => a.time - b.time);

const buildUscore = ({ splitParams, noteEvents, syllables, language = DEFAULT_LYRICS_LANGUAGE }: UscoreParams) => {
    const splitNoteEvents = splitNotesOf({ splitParams, noteEvents });
    const noWords = splitHasNoLyrics(splitNoteEvents);
    // The user's syllables, taken in order by the notes that start a syllable (every note, in a wordless part).
    const edited = syllables?.map((syllable) => cleanSyllableForSinsy(syllable, language));
    let editedIdx = 0;
    let lastSyllable: string | undefined;
    let syllableStarts = 0;
    // The score's own syllables, as sung, when the part has words and none were edited.
    const scoreSyllables: string[] = [];

    const lines: Line[] = [];
    // Ticks are taken from the rounded running total, so rounding never adds up over a long part.
    let ticksSoFar = 0;
    const ticksUntil = (seconds: number) => Math.max(ticksSoFar, Math.round(seconds * TICKS_PER_SECOND));
    // The syllable being sung, for melismas; cleared by a rest.
    let heldSyllable: string | undefined;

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
        const cleaned = cleanSyllableForSinsy(event.lyrics, language);
        const previous = lines[lines.length - 1];
        const startsSyllable = noWords || event.lyricsChanged || heldSyllable === undefined;
        if (startsSyllable) syllableStarts += 1;
        if (edited && startsSyllable && (editedIdx < edited.length || lastSyllable === undefined)) {
            const syllable = edited[editedIdx++] || NO_LYRICS_SYLLABLE;
            lines.push({ kind: "note", ticks, syllable, midi, isStaccato });
            heldSyllable = lastSyllable = syllable;
        } else if (edited) {
            // A note within a syllable, or past the user's last syllable: the syllable is held on its vowel.
            heldSyllable ??= lastSyllable ?? NO_LYRICS_SYLLABLE;
            if (previous?.kind === "note" && previous.midi === midi && !previous.isStaccato) previous.ticks += ticks;
            else
                lines.push({
                    kind: "note",
                    ticks,
                    syllable: sustainedVowelFor(heldSyllable, language),
                    midi,
                    isStaccato,
                });
        } else if (noWords) {
            lines.push({
                kind: "note",
                ticks,
                syllable: NO_LYRICS_SYLLABLE,
                midi,
                isStaccato,
            });
            heldSyllable = NO_LYRICS_SYLLABLE;
        } else if (event.lyricsChanged || heldSyllable === undefined) {
            // A new syllable; a word with no letters left is sung on "ah" rather than left silent.
            const syllable = cleaned || NO_LYRICS_SYLLABLE;
            lines.push({ kind: "note", ticks, syllable, midi, isStaccato });
            scoreSyllables.push(syllable);
            heldSyllable = syllable;
        } else if (previous?.kind === "note" && previous.midi === midi && !previous.isStaccato) {
            // The same syllable on the same pitch: one longer note.
            previous.ticks += ticks;
        } else {
            lines.push({
                kind: "note",
                ticks,
                syllable: sustainedVowelFor(heldSyllable, language),
                midi,
                isStaccato,
            });
        }
        ticksSoFar += ticks;
    }

    // No newline after the last line: Sinsy-NG's reader reads past the end of an empty last line.
    const text = [
        `voice ${language}`,
        ...lines.map((l) =>
            l.kind === "rest" ? `rest ${l.ticks}` : NOTE_LINE(l.ticks, l.syllable, l.midi, l.isStaccato)
        ),
    ].join("\n");
    return { text, syllableStarts, scoreSyllables };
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
