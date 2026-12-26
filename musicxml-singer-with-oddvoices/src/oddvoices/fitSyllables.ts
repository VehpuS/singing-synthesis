// Lyrics for an oddvoices voice that sing exactly one syllable for each note it starts
// (openspec/changes/oddvoices-words-on-time). oddvoices moves on by one vowel a note, and reads each piece of a split
// word by itself: "tion" as "tie-own", two vowels, so every later word came a note late. So did a word of two syllables
// on one note ("heaven"). It runs in the oddvoices worker, where the engine says how it reads a word.

import { type OddVoiceJSON, EventType, createdOddVoiceJSONEvent } from "../oddVoiceJSON/oddVoiceHelpers";
import { type LyricNote, lyricPieces } from "../oddVoiceJSON/lyricNotes";
import { englishSyllables } from "../scoreFiles/utau/syllables";
import { ODDVOICES_VOWELS } from "./ipaToXsampa";

/** A word of the lyrics, as the text of each note it is sung on. */
type SungWord = string[];

/** The engine's phonemes (X-SAMPA) for a word in lower case, from its dictionary or by its letters. */
export type Pronounce = (word: string) => string[];

const SILENCE = "_";
const SCHWA = "@";

/** On a note of several syllables, the longest that each is sung but the one that is held, in seconds. */
const SHORT_SYLLABLE_SECONDS = 0.25;

const isVowel = (phoneme: string) => ODDVOICES_VOWELS.has(phoneme);
const vowelCount = (phonemes: string[]) => phonemes.filter(isVowel).length;

/** Consonants that English starts a syllable with, beside any single one but "N". */
const ONSETS = new Set(
    (
        "p r,b r,t r,d r,k r,g r,f r,T r,S r,p l,b l,k l,g l,f l,s l,t w,d w,k w,g w,s w,T w,s p,s t,s k,s m,s n," +
        "s p r,s t r,s k r,s p l,s k w,p j,b j,k j,g j,f j,v j,m j,h j,n j"
    ).split(",")
);
const startsSyllable = (consonants: string[]) =>
    consonants.length < 2 ? consonants[0] !== "N" : ONSETS.has(consonants.join(" "));

/** Phonemes cut into one piece for each vowel, before the consonants that start the next syllable. */
const cutAtSyllables = (phonemes: string[]): string[][] => {
    const vowels = phonemes.flatMap((phoneme, i) => (isVowel(phoneme) ? [i] : []));
    const cuts = vowels.slice(1).map((vowel, i) => {
        let cut = vowels[i] + 1;
        while (cut < vowel && !startsSyllable(phonemes.slice(cut, vowel))) cut++;
        return cut;
    });
    return [0, ...cuts].map((cut, i) => phonemes.slice(cut, cuts[i]));
};

/** Consonants that a following "i" and another vowel turn into "sh": "tion", "cial", "ssion". */
const SOFTENED = new Set(["t", "k", "s", "s k"]);
/** The sounds the engine puts between two vowels. */
const isGlide = (phoneme: string | undefined) => phoneme === "j" || phoneme === "w";

/** A written syllable that the engine reads as several, on one vowel: "tion" is t I oU n to it, and is sung S @ n. */
const onOneVowel = (phonemes: string[]): string[] => {
    const first = phonemes.findIndex(isVowel);
    const second = phonemes.findIndex((phoneme, i) => i > first && isVowel(phoneme));
    const between = phonemes.slice(first + 1, second);
    const isGliding = /^i$/i.test(phonemes[first]) && between.every(isGlide);
    const kept = isGliding ? second : first;
    // Later vowels go, with the glides before them, but for an "er", which leaves its "r".
    const rest = phonemes.slice(kept + 1).flatMap((phoneme, i, all) => {
        if (isVowel(phoneme)) return phoneme === "@`" ? ["r"] : [];
        return isGlide(phoneme) && isVowel(all[i + 1] ?? "") ? [] : [phoneme];
    });
    const start = phonemes.slice(0, first);
    if (!isGliding) return [...start, phonemes[kept], ...rest];
    if (!SOFTENED.has(start.join(" "))) return [...start, "j", phonemes[kept], ...rest];
    return ["S", rest.length > 0 ? SCHWA : phonemes[kept], ...rest];
};

/**
 * The whole word's syllables for its notes, one each, but for an ending that the dictionary counts and scores rarely
 * do ("in-spired" is In spaI j@`d), which stays on the note before. Undefined when they don't fit.
 */
const onNotes = (syllables: string[][], notes: number): string[][][] | undefined => {
    const perNote: string[][][] = [];
    let extra = syllables.length - notes;
    for (const syllable of syllables) {
        if (extra > 0 && perNote.length > 0 && isGlide(syllable[0]) && syllable[1].startsWith(SCHWA)) {
            perNote[perNote.length - 1].push(syllable);
            extra--;
        } else perNote.push([syllable]);
    }
    return extra === 0 ? perNote : undefined;
};

/** What each note of a word sings: its syllables as phonemes, or undefined to leave it as written. */
const fitWord = (word: SungWord, pronounce: Pronounce): Array<string[][] | undefined> => {
    // Between slashes is a pronunciation, from another language (pronouncedLyrics.ts) or the user.
    const asRead = (text: string) => (text.startsWith("/") ? text : text.toLowerCase().replace(/[^a-z']/g, ""));
    const read = (text: string) => pronounce(asRead(text)).filter((phoneme) => phoneme !== SILENCE);
    const readings = word.map((text) => text.split(" ").map(read));
    const counts = readings.map((words) => vowelCount(words.flat()));
    if (counts.every((count) => count === 1)) return word.map(() => undefined);

    if (word.length > 1 && !word.some((text) => /[/ ]/.test(text))) {
        const whole = onNotes(cutAtSyllables(read(word.join(""))), word.length);
        if (whole) return whole;
    }
    return readings.map((words, i) => {
        if (counts[i] < 2) return undefined;
        const syllables = words.flatMap(cutAtSyllables);
        const isSeveral = /[/ ]/.test(word[i]) || englishSyllables(word[i]).length > 1;
        if (isSeveral || onNotes(syllables, 1)) return syllables;
        // "ba" is "B.A." to the dictionary. No word ends in two apostrophes, so with them it is read by its letters.
        const byLetters = read(`${word[i]}''`);
        if (byLetters.findIndex(isVowel) === byLetters.length - 1 && startsSyllable(byLetters.slice(0, -1))) {
            return [byLetters.map((phoneme) => (phoneme === "{}" ? "A" : phoneme))];
        }
        return word.length > 1 ? [onOneVowel(words.flat())] : syllables;
    });
};

/** When each syllable of a note starts: the first full vowel is held, and the others are short. */
const syllableTimes = (syllables: string[][], start: number, end: number): number[] => {
    const short = Math.min(SHORT_SYLLABLE_SECONDS, (end - start) / syllables.length);
    const held = Math.max(
        syllables.findIndex((syllable) => syllable.some((phoneme) => isVowel(phoneme) && phoneme !== SCHWA)),
        0
    );
    return syllables.map((_, i) => (i <= held ? start + i * short : end - (syllables.length - i) * short));
};

/** The lyrics word by word, or undefined when they don't line up with the notes. */
const wordsOf = (lyrics: string, notes: readonly LyricNote[]): SungWord[] | undefined => {
    const pieces = lyricPieces(lyrics);
    const isOnePerNote = pieces.length === notes.length;
    if (!isOnePerNote && pieces.length !== notes.reduce((sum, { words }) => sum + words, 0)) return undefined;
    const words: SungWord[] = [];
    for (const note of notes) {
        const text = pieces.splice(0, isOnePerNote ? 1 : note.words).join(" ");
        if (note.continuesWord && words.length > 0) words[words.length - 1].push(text);
        else words.push([text]);
    }
    return words;
};

/**
 * The part's input with one syllable for each note it starts (`notes`, in order). A word the engine reads right stays
 * as written. One it doesn't is sung as the engine reads the whole word, a syllable a note; one with more syllables than
 * notes has its note divided between them. The input comes back as it is when nothing needs fitting, or when its lyrics
 * don't line up with the notes.
 */
export const fitSyllables = (input: OddVoiceJSON, notes: readonly LyricNote[], pronounce: Pronounce): OddVoiceJSON => {
    const starts = input.events.flatMap((event, i) => (event.type === EventType.NoteOn ? [i] : []));
    const words = starts.length === notes.length ? wordsOf(input.lyrics, notes) : undefined;
    if (!words) return input;
    const fitted = words.flatMap((word) => fitWord(word, pronounce));
    if (fitted.every((syllables) => !syllables)) return input;

    const added = fitted.flatMap((syllables, i) => {
        if (!syllables || syllables.length < 2) return [];
        const { time } = input.events[starts[i]];
        const end = input.events.slice(starts[i]).find((event) => event.type === EventType.NoteOff)?.time ?? time;
        return syllableTimes(syllables, time, end)
            .slice(1)
            .flatMap((time) => [
                createdOddVoiceJSONEvent({ eventType: EventType.NoteOff, time }),
                createdOddVoiceJSONEvent({ eventType: EventType.NoteOn, time }),
            ]);
    });
    return {
        ...input,
        lyrics: words
            .flat()
            .map((text, i) => fitted[i]?.map((syllable) => `/${syllable.join("")}/`).join(" ") ?? text)
            .join(" "),
        // The sort is stable: events at one time keep their order.
        events: added.length > 0 ? [...input.events, ...added].sort((a, b) => a.time - b.time) : input.events,
    };
};
