import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";
import { generateUscoreForSplit } from "../../sinsyInput";

/** One part of the score: its oddvoices input and, for the Sinsy engine, its uscore text. */
export type ScorePart = ReturnType<typeof createSplitOddVoiceJsonInputsFromMusicXml>[number] & {
    /** What Sinsy sings for the part (sinsy-wasm-engine design Decision 1); a few KB, made when the score is read. */
    uscore: string;
};
export type ScoreParts = ScorePart[];

/** A MusicXML file's parts, ready to synthesize, or the message to show when the file can't be used. */
export const readScore = (fileName: string, text: string): { parts: ScoreParts } | { error: string } => {
    let parts: ScoreParts;
    try {
        parts = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(text)).map((part) => ({
            ...part,
            uscore: generateUscoreForSplit({
                splitParams: part.splitParams,
                noteEvents: part.unparsedPartEvents.noteEvents,
            }),
        }));
    } catch (error) {
        console.warn(`Could not convert ${fileName}`, error);
        return { error: `“${fileName}” is not a MusicXML score this app can read.` };
    }
    if (parts.length === 0) return { error: `“${fileName}” has no parts to sing.` };
    return { parts };
};
