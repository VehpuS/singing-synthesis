import { isKana, kanaFor } from "./kana";
import { endOf, type SongNote, type SongTrack, type SungNote, type Syllabic, type Syllable } from "./song";
import { englishSyllables } from "./syllables";

/** Ticks that a divided note's parts are rounded to when it is long enough, so the score can write them. */
const WRITABLE = 10;

/** What is sung when a note has only a phoneme hint, or nothing. */
const NO_WORD = "ah";
const NO_KANA = "あ";

/** Lyrics that hold the syllable before; "+" alone asks for the word's next syllable. */
const HOLDS = /^(\+.+|[-ー~_…]|\.{2,})$/;
const NEXT_SYLLABLE = "+";

/** Two sounds from a voicebank recorded in pairs: "a か", "- か", "n shi", "ou sh". */
const PAIR = /^(\S{1,4}) (\S+)$/;
/** The second sound of a pure transition ("a k") or of an ending ("a -", "a R"), with no vowel to sing. */
const NO_VOWEL = /^([b-df-hj-np-tv-z]{1,3}|-)$/i;

/** The share of a track's lyrics that must be Japanese syllables for one of no stated language to be Japanese. */
const NEARLY_ALL = 0.9;

/** The language tag eSpeak reads Chinese in Latin letters by. */
const PINYIN = "cmn-Latn-pinyin";

/** The lyric without the phoneme hint OpenUtau writes after it ("love [l ah v]"). */
const withoutHint = (lyric: string): string => lyric.replace(/\[[^\]]*\]\s*$/, "").trim();

/** A pair of sounds as the syllable it sings, or a hold for a transition; any other lyric as it is. */
const singlePair = (lyric: string, language: string | undefined): string => {
    const second = PAIR.exec(lyric)?.[2];
    if (!second) return lyric;
    if (isKana(second)) return second;
    // With no language given, "oh my" may still be English words.
    const mayBeWords = language === "en" || (language === undefined && /y$/i.test(second));
    return NO_VOWEL.test(second) && !mayBeWords ? "-" : lyric;
};

/** The Japanese syllable a lyric sings, in kana, from kana, Latin letters or a pair ending in them. */
const japanese = (lyric: string): string | undefined => {
    if (isKana(lyric)) return lyric;
    return kanaFor(lyric) ?? kanaFor(PAIR.exec(lyric)?.[2] ?? "");
};

const isJapanese = (language: string | undefined, lyrics: string[]): boolean => {
    if (language) return language === "ja";
    const words = lyrics
        .map((lyric) => singlePair(lyric, "ja"))
        .filter((lyric) => lyric !== NEXT_SYLLABLE && !HOLDS.test(lyric));
    return words.length > 0 && words.filter(japanese).length >= NEARLY_ALL * words.length;
};

const syllabicAt = (i: number, count: number): Syllabic =>
    count === 1 ? "single" : i === 0 ? "begin" : i === count - 1 ? "end" : "middle";

/** The syllables of what one lyric says, which may be several words. */
const syllablesOf = (lyric: string, language: string | undefined): Syllable[] =>
    lyric.split(/\s+/).flatMap((word) => {
        // Only English is split: the app reads Latin letters of no stated language as English too.
        const parts =
            language === undefined || language === "en"
                ? word.split(/(?<=[a-z])-(?=[a-z])/i).flatMap(englishSyllables)
                : [word];
        return parts.map((text, i) => ({ text, syllabic: syllabicAt(i, parts.length), language }));
    });

/** A note divided into one for each syllable, equal in length (to the nearest 10 ticks where that leaves room). */
const divide = (note: SongNote, syllables: Syllable[]): SungNote[] => {
    const count = Math.min(syllables.length, note.length);
    const step = note.length >= WRITABLE * count ? WRITABLE : 1;
    const cuts = Array.from({ length: count + 1 }, (_, i) =>
        i === count ? note.length : Math.round((i * note.length) / count / step) * step
    );
    return syllables.slice(0, count).map((syllable, i) => ({
        start: note.start + cuts[i],
        length: cuts[i + 1] - cuts[i],
        pitch: note.pitch,
        syllable,
    }));
};

/**
 * A track's notes with at most one syllable each (openspec/changes/import-utau-projects, Decision 5), since OddVoices
 * sings one a note and would fall behind. Notes with none hold the syllable before.
 */
export const singableNotes = ({ notes, language }: SongTrack): SungNote[] => {
    const lyrics = notes.map((note) => withoutHint(note.lyric));
    const inJapanese = isJapanese(language, lyrics);
    const read = (lyric: string): string => {
        if (lyric === NEXT_SYLLABLE || HOLDS.test(lyric)) return lyric;
        const sung = singlePair(lyric, inJapanese ? "ja" : language);
        return inJapanese ? japanese(sung) || sung || NO_KANA : sung || NO_WORD;
    };
    const tagFor = (lyric: string): string | undefined => {
        if (inJapanese) return "ja";
        return language === "zh" && /^[a-z\s]+$/i.test(lyric) ? PINYIN : language;
    };

    const sung: SungNote[] = [];
    /** Where the word being sung has a note to give each of its next syllables, and the syllables themselves. */
    let slots: number[] = [];
    let waiting: Syllable[] = [];
    const endWord = () => {
        // Each slot takes a syllable, and the last takes all that are left, divided between them.
        const placed = slots.map((slot, i) => ({
            slot,
            syllables: i === slots.length - 1 ? waiting.slice(i) : waiting.slice(i, i + 1),
        }));
        for (const { slot, syllables } of placed.reverse()) {
            const { start, length, pitch } = sung[slot];
            if (syllables.length > 0) sung.splice(slot, 1, ...divide({ start, length, pitch, lyric: "" }, syllables));
        }
        slots = [];
        waiting = [];
    };

    notes.forEach((note, i) => {
        const { start, length, pitch } = note;
        const lyric = read(lyrics[i]);
        const before = notes[i - 1];
        const isTouching = before !== undefined && endOf(before) === start;
        const isHeld = HOLDS.test(lyric);
        if (isHeld || lyric === NEXT_SYLLABLE) {
            if (slots.length > 0 && !isHeld) slots.push(sung.length);
            sung.push({ start, length, pitch });
            return;
        }
        // "ん" has no vowel of its own for OddVoices to sing: it closes the syllable before, held over this note.
        if (lyric === "ん" && inJapanese && isTouching && waiting.length > 0) {
            waiting[waiting.length - 1].text += lyric;
            sung.push({ start, length, pitch });
            return;
        }
        endWord();
        slots = [sung.length];
        waiting = syllablesOf(lyric, tagFor(lyric));
        sung.push({ start, length, pitch });
    });
    endWord();
    // After a rest, or at the start, there is no syllable to hold.
    return sung.map((note, i) => {
        const isHeld = i > 0 && endOf(sung[i - 1]) === note.start;
        if (note.syllable || isHeld) return note;
        return { ...note, syllable: { text: inJapanese ? NO_KANA : NO_WORD, syllabic: "single", language } };
    });
};
