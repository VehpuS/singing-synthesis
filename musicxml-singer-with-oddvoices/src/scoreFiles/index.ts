import { isZip } from "./signature";

export { ScoreFileError } from "./errors";

/**
 * The MusicXML text in a score file's bytes (openspec/changes/open-compressed-mxl, Decision 1): a file that starts
 * like a zip is opened as .mxl, whatever its name; anything else is read as UTF-8 text, as `File.text()` reads it.
 * The .mxl reader is loaded only when a zip arrives. Throws a `ScoreFileError` when an .mxl can't be opened.
 */
export const scoreTextFromBytes = async (bytes: Uint8Array, fileName: string): Promise<string> => {
    if (!isZip(bytes)) return new TextDecoder().decode(bytes);
    const { readMxl } = await import("./mxl");
    return readMxl(bytes, fileName);
};

/** The MusicXML text in a chosen or dropped file, .musicxml, .xml or .mxl. */
export const readScoreFile = async (file: File): Promise<string> =>
    scoreTextFromBytes(new Uint8Array(await file.arrayBuffer()), file.name);
