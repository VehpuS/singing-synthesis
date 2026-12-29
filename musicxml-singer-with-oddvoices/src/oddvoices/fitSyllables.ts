// Lyrics for an oddvoices voice that sing exactly one syllable for each note it starts, and a split word joined up
// (openspec/changes/oddvoices-words-on-time). oddvoices moves on by one vowel a note, and takes each piece of a split
// word for a word of its own. It read "tion" as "tie-own", two vowels, so every later word came a note late, as after a
// word of two syllables on one note ("heaven"). And it put a silence around each piece, which swallowed consonants: the
// "l" of "ce-le-bra-tion" was hardly there. It runs in the oddvoices worker, where the engine says how it reads a word.

import { type OddVoiceJSON, EventType, createdOddVoiceJSONEvent } from "../oddVoiceJSON/oddVoiceHelpers";
import { type LyricNote, lyricPieces } from "../oddVoiceJSON/lyricNotes";
import { englishSyllables } from "../scoreFiles/utau/syllables";
import { ODDVOICES_VOWELS } from "./ipaToXsampa";

/** A word of the lyrics, as the text of each note it is sung on. */
type SungWord = string[];

/** What a note, or a part of one, sings on one vowel. */
interface Syllable {
    phonemes: string[];
    /** Whether it begins a word, so that nothing leads into it from the one before. */
    startsWord: boolean;
}

/** How the engine reads text in lower case. */
export interface EngineReadings {
    /** Its phonemes (X-SAMPA) for a word, from its dictionary or by its letters. */
    pronounce: (word: string) => string[];
    /** Whether its dictionary has the word. */
    isWord: (word: string) => boolean;
}

const SILENCE = "_";
const SCHWA = "@";

/** On a note of several syllables, the longest that each is sung but the one that is held, in seconds. */
const SHORT_SYLLABLE_SECONDS = 0.25;
/** The same for the last one. The voices fade out over about half a second: in less, the "er" of "our" was all fade. */
const LAST_SYLLABLE_SECONDS = 0.5;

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

/** A note's syllables, each with the one vowel that the engine moves on by: "shh" gets one, and the "fr" of "fr-om". */
const withVowels = (syllables: Syllable[], next: Syllable[] | undefined): Syllable[] =>
    syllables.map((it) => {
        if (it.phonemes.some(isVowel)) return it;
        const following = next?.[0].phonemes[0] ?? "";
        if (isVowel(following)) return { ...it, phonemes: [...it.phonemes, following] };
        return { ...it, phonemes: [...it.phonemes.slice(0, -1), SCHWA, ...it.phonemes.slice(-1)] };
    });

/** What each note of a word sings, or undefined to leave the word as written: on one note, with one vowel. */
const fitWord = (word: SungWord, { pronounce, isWord }: EngineReadings): Syllable[][] | undefined => {
    // Between slashes is a pronunciation, from another language (pronouncedLyrics.ts) or the user.
    const asRead = (text: string) => (text.startsWith("/") ? text : text.toLowerCase().replace(/[^a-z']/g, ""));
    const read = (text: string) => pronounce(asRead(text)).filter((phoneme) => phoneme !== SILENCE);
    if (word.length === 1 && vowelCount(word[0].split(" ").flatMap(read)) === 1) return undefined;

    /** The syllables of the most notes from this one that spell a word of the dictionary, or undefined for one note. */
    const wholeWordFrom = (note: number): string[][][] | undefined => {
        for (let end = word.length; end > note + 1; end--) {
            const texts = word.slice(note, end);
            // "la-la" is two of one syllable, whatever the dictionary has as "lala" ("lah-luh") or "aa" ("A.A.").
            const isRepeated = texts.every((text) => asRead(text) === asRead(texts[0]));
            if (isRepeated || texts.some((text) => /[/ ]/.test(text)) || !isWord(asRead(texts.join("")))) continue;
            const whole = onNotes(cutAtSyllables(read(texts.join(""))), texts.length);
            if (whole) return whole;
        }
        return undefined;
    };
    /** A note read by itself: the syllables of each of the words on it. */
    const pieceAt = (note: number): string[][][] => {
        const words = word[note].split(" ").map((text) => cutAtSyllables(read(text)));
        const syllables = words.flat();
        if (syllables.length < 2) return words;
        const isSeveral = /[/ ]/.test(word[note]) || englishSyllables(word[note]).length > 1;
        if (isSeveral || onNotes(syllables, 1)) return words;
        // "ba" is "B.A." to the dictionary. No word ends in two apostrophes, so with them it is read by its letters.
        const byLetters = read(`${word[note]}''`);
        if (byLetters.findIndex(isVowel) === byLetters.length - 1 && startsSyllable(byLetters.slice(0, -1))) {
            return [[byLetters.map((phoneme) => (phoneme === "{}" ? "A" : phoneme))]];
        }
        return word.length > 1 ? [[onOneVowel(syllables.flat())]] : words;
    };

    const perNote: Syllable[][] = [];
    while (perNote.length < word.length) {
        const note = perNote.length;
        const whole = wholeWordFrom(note)?.map((syllables) => [syllables]);
        for (const words of whole ?? [pieceAt(note)]) {
            const isFirstNote = perNote.length === 0;
            perNote.push(
                words.flatMap((syllables, w) =>
                    syllables.map((phonemes, i) => ({ phonemes, startsWord: i === 0 && (w > 0 || isFirstNote) }))
                )
            );
        }
    }
    return perNote.map((syllables, note) => withVowels(syllables, perNote[note + 1]));
};

/** Vowels that seldom carry a word's weight when another does. */
const WEAK_VOWELS = new Set([SCHWA, "@`", "I", "i"]);
const hasFullVowel = ({ phonemes }: Syllable) => phonemes.some((p) => isVowel(p) && !WEAK_VOWELS.has(p));
/** Whether a syllable may lead up to a heavier one: "a-way", "be-low", but not "win-dow". */
const isLight = ({ phonemes }: Syllable) => phonemes.includes(SCHWA) || /^i$/i.test(phonemes[phonemes.length - 1]);

/** When each syllable of a note starts: the one with the word's weight is held, and the others are short. */
const syllableTimes = (syllables: Syllable[], start: number, end: number): number[] => {
    const share = (end - start) / syllables.length;
    const short = Math.min(SHORT_SYLLABLE_SECONDS, share);
    const last = Math.min(LAST_SYLLABLE_SECONDS, share);
    // The dictionary's stress doesn't get past the engine, so this goes by the vowels.
    const held = syllables.findIndex((it, i) => !isLight(it) || !syllables.slice(i + 1).some(hasFullVowel));
    return syllables.map((_, i) => (i <= held ? start + i * short : end - last - (syllables.length - 1 - i) * short));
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
 * The part's input with one syllable for each note it starts (`notes`, in order). A word on one note that the engine
 * reads with one vowel stays as written. Any other is sung as its dictionary has the whole word, a syllable a note, and
 * joined up from note to note; one with more syllables than notes has its note divided between them. The input comes
 * back as it is when nothing needs fitting, or when its lyrics don't line up with the notes.
 */
export const fitSyllables = (
    input: OddVoiceJSON,
    notes: readonly LyricNote[],
    engine: EngineReadings
): OddVoiceJSON => {
    const starts = input.events.flatMap((event, i) => (event.type === EventType.NoteOn ? [i] : []));
    const words = starts.length === notes.length ? wordsOf(input.lyrics, notes) : undefined;
    if (!words) return input;
    const fitted = words.flatMap((word) => fitWord(word, engine) ?? word.map(() => undefined));
    if (fitted.every((syllables) => !syllables)) return input;

    const timeOf = (note: number) => input.events[starts[note]].time;
    // The next note stops the one before as it starts. A rest stops it sooner.
    const ends = starts.map(
        (start, note) =>
            input.events.slice(start, starts[note + 1]).find((event) => event.type === EventType.NoteOff)?.time ??
            timeOf(Math.min(note + 1, starts.length - 1))
    );
    const added = fitted.flatMap((syllables, note) =>
        syllables && syllables.length > 1
            ? syllableTimes(syllables, timeOf(note), ends[note])
                  .slice(1)
                  .flatMap((time) => [
                      createdOddVoiceJSONEvent({ eventType: EventType.NoteOff, time }),
                      createdOddVoiceJSONEvent({ eventType: EventType.NoteOn, time }),
                  ])
            : []
    );
    // Each word as phonemes between slashes, its syllables with a dot between them, which the engine passes over. After
    // a rest a word starts again: joined to what follows, the engine would sing the next vowel in the rest.
    const lyrics: string[] = [];
    words.flat().forEach((text, note) => {
        const isAfterRest = note === 0 || ends[note - 1] < timeOf(note) - 1e-6;
        const syllables = fitted[note];
        if (!syllables) lyrics.push(text);
        syllables?.forEach(({ phonemes, startsWord }, i) => {
            const sung = phonemes.join("");
            if (startsWord || (i === 0 && isAfterRest)) lyrics.push(`/${sung}/`);
            else lyrics.push(`${lyrics.pop()?.slice(0, -1)}.${sung}/`);
        });
    });
    return {
        ...input,
        lyrics: lyrics.join(" "),
        // The sort is stable: events at one time keep their order.
        events: added.length > 0 ? [...input.events, ...added].sort((a, b) => a.time - b.time) : input.events,
    };
};
