import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";

export type ScoreParts = ReturnType<typeof createSplitOddVoiceJsonInputsFromMusicXml>;

/** A MusicXML file's parts, ready to synthesize, or the message to show when the file can't be used. */
export const readScore = (fileName: string, text: string): { parts: ScoreParts } | { error: string } => {
    let parts: ScoreParts;
    try {
        parts = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(text));
    } catch (error) {
        console.warn(`Could not convert ${fileName}`, error);
        return { error: `“${fileName}” is not a MusicXML score this app can read.` };
    }
    if (parts.length === 0) return { error: `“${fileName}” has no parts to sing.` };
    return { parts };
};
