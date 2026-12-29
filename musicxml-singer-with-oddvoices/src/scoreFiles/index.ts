import { isMscx, isUst, isUstx, isZip } from "./signature";

export { ScoreFileError } from "./errors";

/** A score file's MusicXML, and what the page says beside it. */
export interface OpenedScore {
    musicXml: string;
    /** For a song from a singing editor: the sentence that says what the app left out of it, if anything. */
    importNote?: string;
}

/**
 * The MusicXML in a score file's bytes, by what they hold and not by its name: a file that starts like a zip is opened
 * as .mxl (openspec/changes/open-compressed-mxl, Decision 1) or as a MuseScore score, which is turned into MusicXML
 * with its unpacked form (openspec/changes/open-musescore-files, Decision 1), as is a UTAU or OpenUtau song
 * (openspec/changes/import-utau-projects, Decision 1). Anything else is read as UTF-8 text, as `File.text()` reads it.
 * Each reader is loaded only when such a file arrives. Throws a `ScoreFileError` when it can't open one.
 */
export const openScore = async (bytes: Uint8Array, fileName: string): Promise<OpenedScore> => {
    if (isZip(bytes)) {
        const { isMscz, readMxl } = await import("./mxl");
        if (isMscz(bytes, fileName)) {
            const { openMscz } = await import("./museScore");
            return { musicXml: await openMscz(bytes, fileName) };
        }
        return { musicXml: await readMxl(bytes, fileName) };
    }
    if (isUst(bytes)) {
        const { openUst } = await import("./utau");
        return openUst(bytes, fileName);
    }
    const text = new TextDecoder().decode(bytes);
    if (isMscx(text)) {
        const { openMscx } = await import("./museScore");
        return { musicXml: openMscx(text, fileName) };
    }
    if (isUstx(text)) {
        const { openUstx } = await import("./utau");
        return openUstx(text, fileName);
    }
    return { musicXml: text };
};

/** The MusicXML in a chosen or dropped file. */
export const openScoreFile = async (file: File): Promise<OpenedScore> =>
    openScore(new Uint8Array(await file.arrayBuffer()), file.name);
