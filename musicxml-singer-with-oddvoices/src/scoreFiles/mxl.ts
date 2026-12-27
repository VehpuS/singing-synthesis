import { MAX_INFLATED_SCORE_BYTES, SCORE_FILE_MESSAGES, ScoreFileError } from "./errors";
import {
    NoInflaterError,
    readZipEntries,
    readZipEntry,
    ZipFormatError,
    ZipTooLargeError,
    ZipUnsupportedError,
    type ZipEntry,
} from "./zip";

const CONTAINER = "META-INF/container.xml";
const MAX_CONTAINER_BYTES = 1024 * 1024;
const MUSICXML_MEDIA_TYPES = ["application/vnd.recordare.musicxml+xml", "application/vnd.recordare.musicxml"];
const MUSICXML_NAME = /\.(musicxml|xml)$/i;

/** Text from the score's bytes: UTF-16 when it starts with a UTF-16 byte order mark, otherwise UTF-8. */
export const decodeScoreText = (bytes: Uint8Array): string => {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
    return new TextDecoder("utf-8").decode(bytes);
};

/**
 * The score in a MuseScore archive (.mscz): the .mscx beside the archive's folders, which hold its parts and pictures
 * (openspec/changes/open-musescore-files, Decision 1).
 */
export const museScoreEntry = (entries: ZipEntry[]): ZipEntry | undefined =>
    entries.find((entry) => /^[^/]+\.mscx$/i.test(entry.name));

/** Whether a zip holds a MuseScore score. A damaged one doesn't say what it holds, so its name decides. */
export const isMscz = (bytes: Uint8Array, fileName: string): boolean => {
    try {
        return museScoreEntry(readZipEntries(bytes)) !== undefined;
    } catch {
        return /\.mscz$/i.test(fileName);
    }
};

/** The entry the container's first MusicXML `rootfile` names, if it names one the archive has. */
const rootFileFromContainer = async (
    bytes: Uint8Array,
    byName: Map<string, ZipEntry>
): Promise<ZipEntry | undefined> => {
    const container = byName.get(CONTAINER);
    if (!container) return undefined;
    let text: string;
    try {
        text = decodeScoreText(await readZipEntry(bytes, container, MAX_CONTAINER_BYTES));
    } catch (error) {
        if (error instanceof NoInflaterError) throw error;
        // A container that can't be read is no worse than no container: look for the score by its name.
        return undefined;
    }
    const document = new DOMParser().parseFromString(text, "application/xml");
    for (const rootFile of Array.from(document.getElementsByTagNameNS("*", "rootfile"))) {
        const mediaType = rootFile.getAttribute("media-type");
        if (mediaType && !MUSICXML_MEDIA_TYPES.includes(mediaType.trim())) continue;
        const path = (rootFile.getAttribute("full-path") ?? "").replace(/^\/+/, "");
        return byName.get(path);
    }
    return undefined;
};

/** The archive's only MusicXML file outside META-INF, when there is exactly one. */
const onlyMusicXmlEntry = (entries: ZipEntry[]): ZipEntry | undefined => {
    const candidates = entries.filter(
        (entry) => !entry.name.startsWith("META-INF/") && !entry.name.endsWith("/") && MUSICXML_NAME.test(entry.name)
    );
    return candidates.length === 1 ? candidates[0] : undefined;
};

/**
 * The MusicXML text inside an .mxl archive (openspec/changes/open-compressed-mxl, Decision 3): the score the
 * container names, or the archive's only MusicXML file. Throws a `ScoreFileError` naming `fileName` when it can't.
 */
export const readMxl = async (bytes: Uint8Array, fileName: string): Promise<string> => {
    try {
        const entries = readZipEntries(bytes);
        const byName = new Map(entries.map((entry) => [entry.name, entry]));
        const score = (await rootFileFromContainer(bytes, byName)) ?? onlyMusicXmlEntry(entries);
        if (!score) throw new ScoreFileError(SCORE_FILE_MESSAGES.noScore(fileName));
        return decodeScoreText(await readZipEntry(bytes, score, MAX_INFLATED_SCORE_BYTES));
    } catch (error) {
        if (error instanceof ScoreFileError) throw error;
        if (error instanceof NoInflaterError) throw new ScoreFileError(SCORE_FILE_MESSAGES.noInflater());
        if (error instanceof ZipTooLargeError) throw new ScoreFileError(SCORE_FILE_MESSAGES.tooLarge(fileName));
        if (error instanceof ZipUnsupportedError) throw new ScoreFileError(SCORE_FILE_MESSAGES.unsupported(fileName));
        if (error instanceof ZipFormatError || error instanceof RangeError) {
            throw new ScoreFileError(SCORE_FILE_MESSAGES.damaged(fileName));
        }
        throw error;
    }
};
