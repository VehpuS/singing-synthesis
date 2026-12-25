import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { Voice, voiceEngine } from "../../oddvoices/oddvoicesUtils";
import { needsPronunciation } from "../../oddvoices/pronouncedLyrics";
import { type PlayOrder, type VerseChoice, readPlayOrder } from "../../musicXmlParsing/playOrder";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";
import {
    generateUscoreForSplit,
    isEnglish,
    languagesForSplit,
    lyricsToSyllables,
    scoreSyllablesForSplit,
    sungSyllablesForSplit,
    syllableCountForSplit,
} from "../../sinsyInput";
import {
    type LyricsContext,
    guessLyricsLanguage,
    lyricsLanguageCodes,
    scriptOf,
} from "../../sinsyInput/lyricsLanguage";

/** One part of the score: its oddvoices input and, for the Sinsy engine, its uscore text. */
export type ScorePart = ReturnType<typeof createSplitOddVoiceJsonInputsFromMusicXml>[number] & {
    /** What Sinsy sings for the part (sinsy-wasm-engine design Decision 1); a few KB, made when the score is read. */
    uscore: string;
    /** How many syllables Sinsy sings in the part, for the hint in "Edit lyrics". */
    sinsySyllableCount: number;
    /**
     * The Sinsy language its lyrics are sung in (sinsyInput/lyricsLanguage.ts): the score's language, guessed when the
     * score is read and changeable, or the part's own.
     */
    lyricsLanguage: string;
    /** Set when the part has a language of its own, chosen in its menu, instead of the score's. */
    lyricsLanguageOverride?: string;
    /**
     * What the whole score's lyrics are mostly written in, so a word in another writing system, or tagged with another
     * language, is sung in its own language (sinsy-languages 5.4).
     */
    scoreLyricsContext: LyricsContext;
    /** The oddvoices lyrics the score gave the part, before any edit, for "Restore generated lyrics". */
    generatedLyrics: string;
    /**
     * When any of its words is sung in a language other than English, the score's own syllables as Sinsy sings them,
     * joined with spaces: what "Edit lyrics" shows for a part sung by Sinsy, since the oddvoices lyrics keep only the
     * letters a to z. Absent in English and in a wordless part.
     */
    sinsyScoreLyrics?: string;
    /**
     * Languages the user chose for single syllables in "Edit lyrics" (sinsy-languages 5.5), by the syllable's place
     * among the notes that start one. They stay when the lyrics or the part's language change.
     */
    wordLanguageOverrides?: Readonly<Record<number, string>>;
};
export type ScoreParts = ScorePart[];

/** How a score with several verses can be sung, and how it is (openspec/changes/sing-repeats-and-verses). */
export type ScoreVerses = Required<Pick<PlayOrder, "choices" | "choice">>;

/** Whether the user changed a part's words, or the language of any of them, in "Edit lyrics". */
export const hasEditedLyrics = (
    part: Pick<ScorePart, "output" | "generatedLyrics" | "wordLanguageOverrides">
): boolean => part.output.lyrics !== part.generatedLyrics || part.wordLanguageOverrides !== undefined;

/** A word of a part's lyrics as "Edit lyrics" lists it: its syllables, and the language Sinsy sings it in. */
export interface LyricsWord {
    /** The word as written ("ol-der" for two syllables). */
    text: string;
    /** Its syllables' places among the notes that start one: the keys of `wordLanguageOverrides`. */
    syllables: number[];
    /** The language it is sung in; undefined when its syllables are sung in different languages. */
    language?: string;
    /** The language it would be sung in with no choice of the user's; undefined when its syllables differ. */
    automatic?: string;
    /** Set when the user chose a language for any of its syllables. */
    chosen: boolean;
}

/**
 * Whether the lyrics language matters to how a part is sung in a voice: always for Sinsy; for oddvoices, while any of
 * its words isn't English, which it then pronounces in their language (oddvoices-other-scripts), or once the user chose
 * a language for it or its words, so the choice can be changed back. Where it matters, the part's menu offers "Lyrics
 * language" and "Edit lyrics" shows its syllables as written, each word with its language.
 */
export const wordsFollowLanguage = (
    part: Pick<ScorePart, "uscore" | "lyricsLanguageOverride" | "wordLanguageOverrides">,
    voice: Voice
): boolean =>
    voiceEngine(voice) === "sinsy" ||
    needsPronunciation(part.uscore) ||
    part.lyricsLanguageOverride !== undefined ||
    Object.keys(part.wordLanguageOverrides ?? {}).length > 0;

/** The one value all of a list has, or undefined. */
const shared = (values: string[]) => (values.every((value) => value === values[0]) ? values[0] : undefined);

type SinsyFields = Pick<
    ScorePart,
    "uscore" | "sinsySyllableCount" | "lyricsLanguage" | "sinsyScoreLyrics" | "wordLanguageOverrides"
>;

type SinsyPart = Pick<ScorePart, "splitParams" | "unparsedPartEvents" | "scoreLyricsContext">;

/** The uscore parameters of a part in a language; with `override`, the language is the part's own. */
const uscoreParams = (
    part: SinsyPart,
    language: string,
    override: boolean | undefined,
    wordLanguages: Readonly<Record<number, string>> | undefined
) => ({
    splitParams: part.splitParams,
    noteEvents: part.unparsedPartEvents.noteEvents,
    language,
    context: override ? { xmlLang: part.scoreLyricsContext.xmlLang } : part.scoreLyricsContext,
    wordLanguages,
});

/**
 * A part's Sinsy input in a language; `syllables` are edited lyrics, sung instead of the score's. The score's language
 * goes by what the score's lyrics are mostly written in, and a part's own language by the part's (`override`).
 */
const sinsyFields = (
    part: SinsyPart,
    language: string,
    {
        syllables,
        override,
        wordLanguages,
    }: { syllables?: string[]; override?: boolean; wordLanguages?: Readonly<Record<number, string>> } = {}
): SinsyFields => {
    // With no choice of the user's: the count of syllables, and the score's syllables as written, so Edit lyrics keeps
    // showing the same lyrics whatever languages were chosen for single words.
    const unchosen = uscoreParams(part, language, override, undefined);
    const sinsySyllableCount = syllableCountForSplit(unchosen);
    // A choice for a syllable the part no longer sings (the lyrics or the part changed) is dropped.
    const kept = Object.fromEntries(
        Object.entries(wordLanguages ?? {}).filter(([index]) => Number(index) < sinsySyllableCount)
    );
    const params = uscoreParams(part, language, override, kept);
    const scoreSyllables = languagesForSplit(unchosen).every(isEnglish) ? [] : scoreSyllablesForSplit(unchosen);
    return {
        uscore: generateUscoreForSplit(syllables ? { ...params, syllables } : params),
        sinsySyllableCount,
        lyricsLanguage: language,
        sinsyScoreLyrics: scoreSyllables.length > 0 ? scoreSyllables.join(" ") : undefined,
        wordLanguageOverrides: Object.keys(kept).length > 0 ? kept : undefined,
    };
};

/** Whether lyrics are the score's own, as the part shows them, rather than lyrics the user wrote. */
const isScoreLyrics = (part: ScorePart, lyrics: string) =>
    lyrics === part.generatedLyrics || lyrics === part.sinsyScoreLyrics;

/**
 * The lyrics a part's card and "Edit lyrics" show: the score's own until the user edits them, as Sinsy sings them when
 * Sinsy sings the part in another language (the oddvoices lyrics keep only a to z); and the score's lyrics as shown,
 * which "Restore generated lyrics" puts back.
 */
export const shownLyrics = (
    part: { output: { lyrics: string }; generatedLyrics?: string; sinsyScoreLyrics?: string },
    sungBySinsy: boolean
): { lyrics: string; scoreLyrics?: string } => {
    const scoreLyrics = (sungBySinsy && part.sinsyScoreLyrics) || part.generatedLyrics || undefined;
    const lyrics =
        part.output.lyrics === part.generatedLyrics ? (scoreLyrics ?? part.output.lyrics) : part.output.lyrics;
    return { lyrics, scoreLyrics };
};

/**
 * The words Sinsy sings for lyrics as they stand in "Edit lyrics" (sinsy-languages 5.5), each with the language it is
 * sung in given the user's `wordLanguages`. A word is what spaces separate in the lyrics; its syllables are what
 * hyphens separate. Lyrics that don't line up with the syllables sung (the score's own, written another way) list each
 * syllable on its own. Words past the last note that starts a syllable are not sung, so not listed.
 */
export const lyricsWords = (
    part: ScorePart,
    lyrics: string,
    wordLanguages: Readonly<Record<number, string>> = {}
): LyricsWord[] => {
    const params = uscoreParams(part, part.lyricsLanguage, Boolean(part.lyricsLanguageOverride), wordLanguages);
    const scoreLyrics = isScoreLyrics(part, lyrics);
    const sung = sungSyllablesForSplit(scoreLyrics ? params : { ...params, syllables: lyricsToSyllables(lyrics) });
    const written = lyrics
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => ({ text: word, count: lyricsToSyllables(word).length }))
        .filter(({ count }) => count > 0);
    const total = written.reduce((sum, { count }) => sum + count, 0);
    // Edited lyrics are sung syllable by syllable in order; the score's own line up only when the counts agree.
    const lineUp = scoreLyrics ? total === sung.length : total >= sung.length;
    const groups = lineUp
        ? written.map(({ text, count }, i, all) => {
              const first = all.slice(0, i).reduce((total, word) => total + word.count, 0);
              return { text, syllables: sung.slice(first, first + count) };
          })
        : sung.map((syllable) => ({ text: syllable.text, syllables: [syllable] }));
    return groups
        .filter(({ syllables }) => syllables.length > 0)
        .map(({ text, syllables }) => ({
            text,
            syllables: syllables.map((syllable) => syllable.index),
            language: shared(syllables.map((syllable) => syllable.language)),
            automatic: shared(syllables.map((syllable) => syllable.automatic)),
            chosen: syllables.some((syllable) => wordLanguages[syllable.index] !== undefined),
        }));
};

/**
 * A MusicXML file's parts, ready to synthesize, the language guessed for its lyrics and, when it has several verses,
 * how they are sung (`verses` chooses; the score's usual way without it); or the message to show when the file can't be
 * used.
 */
export const readScore = (
    fileName: string,
    text: string,
    verses?: VerseChoice
): { parts: ScoreParts; lyricsLanguage: string; verses?: ScoreVerses } | { error: string } => {
    let parts: ScoreParts;
    let order: PlayOrder;
    let lyricsLanguage: string;
    try {
        const score = parseXmlText(text);
        order = readPlayOrder(score, verses);
        const splits = createSplitOddVoiceJsonInputsFromMusicXml(score, order.measures);
        const lyrics = splits
            .flatMap((part) => part.unparsedPartEvents.noteEvents.map((e) => e.lyrics ?? ""))
            .join(" ");
        lyricsLanguage = guessLyricsLanguage(text, lyrics);
        const scoreLyricsContext = { script: scriptOf(lyrics), xmlLang: lyricsLanguageCodes(text)[0] };
        parts = splits.map((part) => ({
            ...part,
            scoreLyricsContext,
            ...sinsyFields({ ...part, scoreLyricsContext }, lyricsLanguage),
            generatedLyrics: part.output.lyrics,
        }));
    } catch (error) {
        console.warn(`Could not convert ${fileName}`, error);
        return {
            error: `“${fileName}” is not a MusicXML score this app can read.`,
        };
    }
    if (parts.length === 0) return { error: `“${fileName}” has no parts to sing.` };
    const { choices, choice } = order;
    return { parts, lyricsLanguage, ...(choice === undefined ? {} : { verses: { choices, choice } }) };
};

/**
 * The part with lyrics the user wrote: oddvoices gets the text, and Sinsy gets its syllables, one for each note that
 * starts a syllable. Lyrics that are the score's own (`generatedLyrics` or `sinsyScoreLyrics`, after "Restore generated
 * lyrics") give the part back its score's lyrics, for both engines. `wordLanguages` are the languages the user chose for
 * single syllables (the part's own until then); choices past the last syllable sung are dropped.
 */
export const withEditedLyrics = (
    part: ScorePart,
    lyrics: string,
    wordLanguages: Readonly<Record<number, string>> | undefined = part.wordLanguageOverrides
): ScorePart => {
    const override = Boolean(part.lyricsLanguageOverride);
    if (isScoreLyrics(part, lyrics)) {
        return {
            ...part,
            ...sinsyFields(part, part.lyricsLanguage, { override, wordLanguages }),
            output: { ...part.output, lyrics: part.generatedLyrics },
        };
    }
    return {
        ...part,
        ...sinsyFields(part, part.lyricsLanguage, {
            syllables: lyricsToSyllables(lyrics),
            override,
            wordLanguages,
        }),
        output: { ...part.output, lyrics },
    };
};

/**
 * The part sung by Sinsy in another language (sinsy-languages 5.2): the score's language, or with `override` the
 * part's own. Lyrics the user edited stay as they are.
 */
export const withLyricsLanguage = (part: ScorePart, language: string, override?: string): ScorePart => {
    const edited = part.output.lyrics !== part.generatedLyrics;
    return {
        ...part,
        ...sinsyFields(part, language, {
            syllables: edited ? lyricsToSyllables(part.output.lyrics) : undefined,
            override: override !== undefined,
            wordLanguages: part.wordLanguageOverrides,
        }),
        lyricsLanguageOverride: override,
    };
};
