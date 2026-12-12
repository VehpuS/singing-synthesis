import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";
import { generateUscoreForSplit, lyricsToSyllables, syllableCountForSplit } from "../../sinsyInput";
import { guessLyricsLanguage } from "../../sinsyInput/lyricsLanguage";

/** One part of the score: its oddvoices input and, for the Sinsy engine, its uscore text. */
export type ScorePart = ReturnType<typeof createSplitOddVoiceJsonInputsFromMusicXml>[number] & {
    /** What Sinsy sings for the part (sinsy-wasm-engine design Decision 1); a few KB, made when the score is read. */
    uscore: string;
    /** How many syllables Sinsy sings in the part, for the hint in "Edit lyrics". */
    sinsySyllableCount: number;
    /** The Sinsy language its lyrics are sung in (sinsyInput/lyricsLanguage.ts), guessed for the whole score. */
    lyricsLanguage: string;
};
export type ScoreParts = ScorePart[];

/** A MusicXML file's parts, ready to synthesize, or the message to show when the file can't be used. */
export const readScore = (fileName: string, text: string): { parts: ScoreParts } | { error: string } => {
    let parts: ScoreParts;
    try {
        const splits = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(text));
        const lyrics = splits
            .flatMap((part) => part.unparsedPartEvents.noteEvents.map((e) => e.lyrics ?? ""))
            .join(" ");
        const lyricsLanguage = guessLyricsLanguage(text, lyrics);
        parts = splits.map((part) => {
            const params = {
                splitParams: part.splitParams,
                noteEvents: part.unparsedPartEvents.noteEvents,
                language: lyricsLanguage,
            };
            return {
                ...part,
                uscore: generateUscoreForSplit(params),
                sinsySyllableCount: syllableCountForSplit(params),
                lyricsLanguage,
            };
        });
    } catch (error) {
        console.warn(`Could not convert ${fileName}`, error);
        return {
            error: `“${fileName}” is not a MusicXML score this app can read.`,
        };
    }
    if (parts.length === 0) return { error: `“${fileName}” has no parts to sing.` };
    return { parts };
};

/**
 * The part with lyrics the user wrote: oddvoices gets the text, and Sinsy gets its syllables, one for each note that
 * starts a syllable. Lyrics that are the score's own (`generatedLyrics`, after "Restore generated lyrics") give the
 * score's syllables back to Sinsy.
 */
export const withEditedLyrics = (part: ScorePart, lyrics: string, generatedLyrics?: string): ScorePart => {
    const params = {
        splitParams: part.splitParams,
        noteEvents: part.unparsedPartEvents.noteEvents,
        language: part.lyricsLanguage,
    };
    return {
        ...part,
        output: { ...part.output, lyrics },
        uscore: generateUscoreForSplit(
            lyrics === generatedLyrics ? params : { ...params, syllables: lyricsToSyllables(lyrics) }
        ),
    };
};
