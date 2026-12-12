import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";
import {
    generateUscoreForSplit,
    isEnglish,
    languagesForSplit,
    lyricsToSyllables,
    scoreSyllablesForSplit,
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
};
export type ScoreParts = ScorePart[];

type SinsyFields = Pick<ScorePart, "uscore" | "sinsySyllableCount" | "lyricsLanguage" | "sinsyScoreLyrics">;

/**
 * A part's Sinsy input in a language; `syllables` are edited lyrics, sung instead of the score's. The score's language
 * goes by what the score's lyrics are mostly written in, and a part's own language by the part's (`override`).
 */
const sinsyFields = (
    part: Pick<ScorePart, "splitParams" | "unparsedPartEvents" | "scoreLyricsContext">,
    language: string,
    { syllables, override }: { syllables?: string[]; override?: boolean } = {}
): SinsyFields => {
    const params = {
        splitParams: part.splitParams,
        noteEvents: part.unparsedPartEvents.noteEvents,
        language,
        context: override ? { xmlLang: part.scoreLyricsContext.xmlLang } : part.scoreLyricsContext,
    };
    const scoreSyllables = languagesForSplit(params).every(isEnglish) ? [] : scoreSyllablesForSplit(params);
    return {
        uscore: generateUscoreForSplit(syllables ? { ...params, syllables } : params),
        sinsySyllableCount: syllableCountForSplit(params),
        lyricsLanguage: language,
        sinsyScoreLyrics: scoreSyllables.length > 0 ? scoreSyllables.join(" ") : undefined,
    };
};

/**
 * A MusicXML file's parts, ready to synthesize, and the language guessed for its lyrics; or the message to show when
 * the file can't be used.
 */
export const readScore = (
    fileName: string,
    text: string
): { parts: ScoreParts; lyricsLanguage: string } | { error: string } => {
    let parts: ScoreParts;
    let lyricsLanguage: string;
    try {
        const splits = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(text));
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
    return { parts, lyricsLanguage };
};

/**
 * The part with lyrics the user wrote: oddvoices gets the text, and Sinsy gets its syllables, one for each note that
 * starts a syllable. Lyrics that are the score's own (`generatedLyrics` or `sinsyScoreLyrics`, after "Restore generated
 * lyrics") give the part back its score's lyrics, for both engines.
 */
export const withEditedLyrics = (part: ScorePart, lyrics: string): ScorePart => {
    if (lyrics === part.generatedLyrics || lyrics === part.sinsyScoreLyrics) {
        return {
            ...part,
            ...sinsyFields(part, part.lyricsLanguage, { override: Boolean(part.lyricsLanguageOverride) }),
            output: { ...part.output, lyrics: part.generatedLyrics },
        };
    }
    return {
        ...part,
        ...sinsyFields(part, part.lyricsLanguage, {
            syllables: lyricsToSyllables(lyrics),
            override: Boolean(part.lyricsLanguageOverride),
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
        }),
        lyricsLanguageOverride: override,
    };
};
