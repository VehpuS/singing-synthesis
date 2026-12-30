import {
    type LanguageChange,
    type LyricsLanguages,
    type PartRef,
    type PlacedSyllable,
    type ScorePosition,
    languagesOf,
} from "../../lyricsLanguages";
import { SAVED_LANGUAGES, readSavedLanguages } from "../../lyricsLanguages/saved";
import { NO_LYRICS_SYLLABLE, createSplitOddVoiceJsonInputsFromMusicXml, type SplitParams } from "../../oddVoiceJSON";
import { Voice, voiceEngine } from "../../oddvoices/oddvoicesUtils";
import { needsPronunciation } from "../../oddvoices/pronouncedLyrics";
import { type PlayOrder, type VerseChoice, readPlayOrder } from "../../musicXmlParsing/playOrder";
import {
    findAllChildrenByTagName,
    findChildByTagName,
    getAttributeValue,
    getTextNode,
    parseXmlText,
} from "../../musicXmlParsing/xmlHelpers";
import {
    type SungSyllable,
    cleanSyllableForSinsy,
    generateUscoreForSplit,
    isEnglish,
    lyricsToSyllables,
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
    /** The languages it is sung in: the score's, as the user chose them so far (lyricsLanguages/). */
    languages: LyricsLanguages;
    /** Whether any of its words is sung in a language that was chosen for its place, not the song's. */
    hasChosenLanguage: boolean;
    /**
     * What the whole score's lyrics are mostly written in, so a word in another writing system, or tagged with another
     * language, is sung in its own language (sinsy-languages 5.4).
     */
    scoreLyricsContext: LyricsContext;
    /** The oddvoices lyrics the score gave the part, before any edit, for "Restore generated lyrics". */
    generatedLyrics: string;
    /**
     * When any of its words is sung in a language other than English, the score's own syllables as they are written,
     * joined with spaces: what "Edit lyrics" shows for a part sung by Sinsy, since the oddvoices lyrics keep only the
     * letters a to z. Absent in English and in a wordless part.
     */
    sinsyScoreLyrics?: string;
};
export type ScoreParts = ScorePart[];

/** How a score with several verses can be sung, and how it is (openspec/changes/sing-repeats-and-verses). */
export type ScoreVerses = Required<Pick<PlayOrder, "choices" | "choice">>;

/** The numbers of a score's verses; none for a score with one. */
export const verseNumbers = (verses: Pick<ScoreVerses, "choices"> | undefined): number[] =>
    (verses?.choices ?? []).filter((choice): choice is number => typeof choice === "number");

/** Whether the user changed a part's words in "Edit lyrics". */
export const hasEditedLyrics = (part: Pick<ScorePart, "output" | "generatedLyrics">): boolean =>
    part.output.lyrics !== part.generatedLyrics;

/** A word that a part sings, with its place in the score and the language it is sung in. */
export interface LyricsWord {
    /** The word as written ("ol-der" for two syllables). */
    text: string;
    /** Where its first and its last syllable start. */
    from: ScorePosition;
    to: ScorePosition;
    verse: number;
    /** The language it is sung in; undefined when its syllables are sung in different languages. */
    language?: string;
    /** The change that says so, if it isn't the song's language. */
    change?: LanguageChange;
}

/**
 * Whether the lyrics language matters to how a part is sung in a voice: always for Sinsy; for oddvoices, while any of
 * its words isn't English, which it then pronounces in their language (oddvoices-other-scripts), or once the user chose
 * a language for some of them. Where it matters, "Edit lyrics" shows its syllables as written.
 */
export const wordsFollowLanguage = (part: Pick<ScorePart, "uscore" | "hasChosenLanguage">, voice: Voice): boolean =>
    voiceEngine(voice) === "sinsy" || needsPronunciation(part.uscore) || part.hasChosenLanguage;

/** The one value all of a list has, or undefined. */
const shared = (values: string[]) => (values.every((value) => value === values[0]) ? values[0] : undefined);

/** The part as languages are chosen for it. */
export const partRef = ({ partIdx, voice, chordLevel }: SplitParams): PartRef => ({
    part: partIdx,
    voice: Number(voice),
    chordLevel,
});

type SinsyPart = Pick<ScorePart, "splitParams" | "unparsedPartEvents" | "scoreLyricsContext">;

/** A part's uscore parameters in the song's language, which it is sung in where nothing else is chosen. */
const uscoreParams = (part: SinsyPart, languages: LyricsLanguages) => ({
    splitParams: part.splitParams,
    noteEvents: part.unparsedPartEvents.noteEvents,
    language: languages.song.language,
    context: part.scoreLyricsContext,
});

/** Lyrics as the user writes them: a word is what spaces separate, and its syllables are what hyphens separate. */
const continuedSyllables = (lyrics: string): boolean[] =>
    lyrics.split(/\s+/).flatMap((word) => lyricsToSyllables(word).map((_, i) => i > 0));

/** Syllables with their places in the written score. `edited` are the lyrics the user wrote, if these are theirs. */
const placeSyllables = (sung: SungSyllable[], edited?: string): PlacedSyllable[] => {
    const continued = edited === undefined ? undefined : continuedSyllables(edited);
    let verse = 1;
    return sung.map(({ index, text, note }) => {
        // A note without a lyric, given one by the user, is sung in the verse around it.
        verse = note.verse ?? verse;
        return {
            text: text.trim(),
            bar: note.writtenMeasureIdx ?? note.measureIdx,
            at: note.quartersIntoMeasure ?? 0,
            verse,
            continuesWord: Boolean(continued ? continued[index] : note.continuesWord),
            xmlLang: edited === undefined ? note.lyricsLang : undefined,
        };
    });
};

/** The syllables a part sings, with their places and languages. `edited` are lyrics the user wrote for it. */
const readSyllables = (part: SinsyPart, languages: LyricsLanguages, edited?: string) => {
    const syllables = edited === undefined ? undefined : lyricsToSyllables(edited);
    const sung = sungSyllablesForSplit({ ...uscoreParams(part, languages), syllables });
    const placed = placeSyllables(sung, edited);
    const chosen = languagesOf(placed, partRef(part.splitParams), languages, part.scoreLyricsContext);
    return sung.map((syllable, i) => ({ ...syllable, place: placed[i], ...chosen[i], automatic: syllable.automatic }));
};

type SinsyFields = Pick<
    ScorePart,
    "uscore" | "sinsySyllableCount" | "languages" | "hasChosenLanguage" | "sinsyScoreLyrics"
>;

// Any language but English, for `cleanSyllableForSinsy` to keep a syllable's own letters.
const AS_WRITTEN = "es";

/** A part's Sinsy input in the score's languages; `edited` are lyrics the user wrote, sung instead of the score's. */
const sinsyFields = (part: SinsyPart, languages: LyricsLanguages, edited?: string): SinsyFields => {
    const params = uscoreParams(part, languages);
    const inScore = readSyllables(part, languages);
    const sung = edited === undefined ? inScore : readSyllables(part, languages, edited);
    // A language's dictionary is fetched for the uscore's first line too, so that is one the part is sung in.
    const base = sung.length && sung.every(({ change }) => change) ? sung[0].language : params.language;
    const isForeign = ({ language, automatic }: (typeof inScore)[number]) =>
        !isEnglish(language) || !isEnglish(automatic);
    return {
        uscore: generateUscoreForSplit({
            ...params,
            language: base,
            wordLanguages: Object.fromEntries(sung.map(({ index, language }) => [index, language])),
            syllables: edited === undefined ? undefined : lyricsToSyllables(edited),
        }),
        sinsySyllableCount: syllableCountForSplit(params),
        languages,
        hasChosenLanguage: sung.some(({ change }) => change),
        sinsyScoreLyrics: inScore.some(isForeign)
            ? inScore
                  .map(
                      (syllable) =>
                          cleanSyllableForSinsy(syllable.text, isForeign(syllable) ? AS_WRITTEN : undefined) ||
                          NO_LYRICS_SYLLABLE
                  )
                  .join(" ")
            : undefined,
    };
};

/** Whether lyrics are the score's own, as the part shows them, rather than lyrics the user wrote. */
const isScoreLyrics = (part: ScorePart, lyrics: string) =>
    lyrics === part.generatedLyrics || lyrics === part.sinsyScoreLyrics;

/**
 * The lyrics a part's card and "Edit lyrics" show: the score's own until the user edits them, as they are written when
 * the part is sung in another language (the oddvoices lyrics keep only a to z); and the score's lyrics as shown, which
 * "Restore generated lyrics" puts back.
 */
export const shownLyrics = (
    part: { output: { lyrics: string }; generatedLyrics?: string; sinsyScoreLyrics?: string },
    followsLanguage: boolean
): { lyrics: string; scoreLyrics?: string } => {
    const scoreLyrics = (followsLanguage && part.sinsyScoreLyrics) || part.generatedLyrics || undefined;
    const lyrics =
        part.output.lyrics === part.generatedLyrics ? (scoreLyrics ?? part.output.lyrics) : part.output.lyrics;
    return { lyrics, scoreLyrics };
};

/**
 * The words a part sings, in the order it sings them, each with its place in the score and its language. Words past the
 * last note that starts a syllable are not sung, so not listed.
 */
export const wordsOfPart = (part: ScorePart, languages: LyricsLanguages = part.languages): LyricsWord[] => {
    const syllables = readSyllables(part, languages, hasEditedLyrics(part) ? part.output.lyrics : undefined);
    const words: Array<typeof syllables> = [];
    for (const syllable of syllables) {
        const last = words[words.length - 1];
        if (last && syllable.place.continuesWord) last.push(syllable);
        else words.push([syllable]);
    }
    return words.map((word) => {
        const [{ place, change }] = word;
        const end = word[word.length - 1].place;
        return {
            text: word.map((syllable) => syllable.place.text).join("-"),
            from: { bar: place.bar, at: place.at },
            to: { bar: end.bar, at: end.at },
            verse: place.verse,
            language: shared(word.map(({ language }) => language)),
            ...(change ? { change } : {}),
        };
    });
};

/** What a read score is: its parts ready to synthesize, and what the page says about the whole of it. */
export interface ReadScore {
    parts: ScoreParts;
    /** The languages saved in the score (lyricsLanguages/saved.ts), or the song's guessed one. */
    languages: LyricsLanguages;
    /** The language guessed for the song. */
    guessedLanguage: string;
    /** Each bar's printed number, in the order they are written. */
    bars: string[];
    /** When it has several verses, how they are sung. */
    verses?: ScoreVerses;
}

/** The languages that MuseScore saved in the score, as its MusicXML export has them. */
const savedLanguagesIn = (scorePartwise: unknown): string | undefined => {
    const miscellaneous = findChildByTagName(findChildByTagName(scorePartwise, "identification"), "miscellaneous");
    const field = findAllChildrenByTagName(miscellaneous, "miscellaneous-field").find(
        (candidate) => getAttributeValue(candidate, "name") === SAVED_LANGUAGES
    );
    return getTextNode(field as Parameters<typeof getTextNode>[0]);
};

const partNamesIn = (scorePartwise: unknown): string[] =>
    findAllChildrenByTagName(findChildByTagName(scorePartwise, "part-list"), "score-part").map(
        (part) => getTextNode(findChildByTagName(part, "part-name") as Parameters<typeof getTextNode>[0])?.trim() ?? ""
    );

/** The printed number of each bar, from the first part: every part has the same bars. */
const barNumbersIn = (scorePartwise: unknown): string[] =>
    findAllChildrenByTagName(findAllChildrenByTagName(scorePartwise, "part")[0], "measure").map(
        (measure, i) => getAttributeValue(measure, "number")?.trim() || String(i + 1)
    );

/**
 * A MusicXML file as it is sung (`verses` chooses how, for a score with several; the score's usual way without it); or
 * the message to show when the file can't be used.
 */
export const readScore = (fileName: string, text: string, verses?: VerseChoice): ReadScore | { error: string } => {
    let read: Omit<ReadScore, "verses">;
    let order: PlayOrder;
    try {
        const score = parseXmlText(text);
        order = readPlayOrder(score, verses);
        const splits = createSplitOddVoiceJsonInputsFromMusicXml(score, order.measures);
        const lyrics = splits
            .flatMap((part) => part.unparsedPartEvents.noteEvents.map((e) => e.lyrics ?? ""))
            .join(" ");
        const guessedLanguage = guessLyricsLanguage(text, lyrics);
        const languages = readSavedLanguages(savedLanguagesIn(score[1]), partNamesIn(score[1]), guessedLanguage) ?? {
            song: { language: guessedLanguage, guessed: true },
            changes: [],
        };
        const scoreLyricsContext = { script: scriptOf(lyrics), xmlLang: lyricsLanguageCodes(text)[0] };
        read = {
            parts: splits.map((part) => ({
                ...part,
                scoreLyricsContext,
                ...sinsyFields({ ...part, scoreLyricsContext }, languages),
                generatedLyrics: part.output.lyrics,
            })),
            languages,
            guessedLanguage,
            bars: barNumbersIn(score[1]),
        };
    } catch (error) {
        console.warn(`Could not convert ${fileName}`, error);
        return {
            error: `“${fileName}” is not a MusicXML score this app can read.`,
        };
    }
    if (read.parts.length === 0) return { error: `“${fileName}” has no parts to sing.` };
    const { choices, choice } = order;
    return { ...read, ...(choice === undefined ? {} : { verses: { choices, choice } }) };
};

/**
 * The part with lyrics the user wrote: oddvoices gets the text, and Sinsy gets its syllables, one for each note that
 * starts a syllable. Lyrics that are the score's own (`generatedLyrics` or `sinsyScoreLyrics`, after "Restore generated
 * lyrics") give the part back its score's lyrics, for both engines. The languages stay with the notes.
 */
export const withEditedLyrics = (part: ScorePart, lyrics: string): ScorePart => {
    const isRestored = isScoreLyrics(part, lyrics);
    return {
        ...part,
        ...sinsyFields(part, part.languages, isRestored ? undefined : lyrics),
        output: { ...part.output, lyrics: isRestored ? part.generatedLyrics : lyrics },
    };
};

/** The part sung in other languages. Lyrics the user edited stay as they are. */
export const withLyricsLanguages = (part: ScorePart, languages: LyricsLanguages): ScorePart => ({
    ...part,
    ...sinsyFields(part, languages, hasEditedLyrics(part) ? part.output.lyrics : undefined),
});
