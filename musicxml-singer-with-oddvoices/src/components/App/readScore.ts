import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";
import {
    generateUscoreForSplit,
    isEnglish,
    lyricsToSyllables,
    scoreSyllablesForSplit,
    syllableCountForSplit,
} from "../../sinsyInput";
import { guessLyricsLanguage } from "../../sinsyInput/lyricsLanguage";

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
    /** The oddvoices lyrics the score gave the part, before any edit, for "Restore generated lyrics". */
    generatedLyrics: string;
    /**
     * In a language other than English, the score's own syllables as Sinsy sings them, joined with spaces: what
     * "Edit lyrics" shows for a part sung by Sinsy, since the oddvoices lyrics keep only the letters a to z. Absent in
     * English and in a wordless part.
     */
    sinsyScoreLyrics?: string;
};
export type ScoreParts = ScorePart[];

type SinsyFields = Pick<ScorePart, "uscore" | "sinsySyllableCount" | "lyricsLanguage" | "sinsyScoreLyrics">;

/** A part's Sinsy input in a language; `syllables` are edited lyrics, sung instead of the score's. */
const sinsyFields = (
    part: Pick<ScorePart, "splitParams" | "unparsedPartEvents">,
    language: string,
    syllables?: string[]
): SinsyFields => {
    const params = {
        splitParams: part.splitParams,
        noteEvents: part.unparsedPartEvents.noteEvents,
        language,
    };
    const scoreSyllables = isEnglish(language) ? [] : scoreSyllablesForSplit(params);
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
        parts = splits.map((part) => ({
            ...part,
            ...sinsyFields(part, lyricsLanguage),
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
            ...sinsyFields(part, part.lyricsLanguage),
            output: { ...part.output, lyrics: part.generatedLyrics },
        };
    }
    return {
        ...part,
        ...sinsyFields(part, part.lyricsLanguage, lyricsToSyllables(lyrics)),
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
        ...sinsyFields(part, language, edited ? lyricsToSyllables(part.output.lyrics) : undefined),
        lyricsLanguageOverride: override,
    };
};
