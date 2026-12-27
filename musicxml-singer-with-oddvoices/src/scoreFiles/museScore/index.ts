import { MAX_INFLATED_SCORE_BYTES, SCORE_FILE_MESSAGES, ScoreFileError } from "../errors";
import { decodeScoreText } from "../mxl";
import { NoInflaterError, readZipEntries, readZipEntry, ZipTooLargeError, type ZipEntry } from "../zip";
import { FractionError } from "./fraction";
import { OldScoreError, UnreadableScoreError } from "./problems";
import { readMscx } from "./readMscx";
import { toMusicXml } from "./toMusicXml";

/** The score in a .mscz: the only .mscx outside its folders, which hold the parts and the thumbnail. */
const isMainScore = ({ name }: ZipEntry) => /^[^/]+\.mscx$/i.test(name);

/** Whether a zip's entries are those of a MuseScore score. */
export const isMscz = (entries: ZipEntry[]) => entries.some(isMainScore);

/** The message for a score that can't be opened: anything that isn't known here comes from a file that is damaged. */
const asScoreFileError = (error: unknown, fileName: string): ScoreFileError => {
    if (error instanceof ScoreFileError) return error;
    if (error instanceof NoInflaterError)
        return new ScoreFileError(SCORE_FILE_MESSAGES.noInflaterForMuseScore(fileName));
    if (error instanceof ZipTooLargeError) return new ScoreFileError(SCORE_FILE_MESSAGES.tooLarge(fileName));
    if (error instanceof OldScoreError) return new ScoreFileError(SCORE_FILE_MESSAGES.oldMuseScore(fileName));
    if (error instanceof UnreadableScoreError || error instanceof FractionError) {
        return new ScoreFileError(SCORE_FILE_MESSAGES.unreadableMuseScore(fileName));
    }
    return new ScoreFileError(SCORE_FILE_MESSAGES.damagedMuseScore(fileName));
};

/**
 * A MuseScore 3 or 4 score's text (.mscx) as MusicXML text, the way .mxl files are unpacked, so everything after
 * opening a file stays as it is (openspec/changes/open-musescore-files, Decision 1). Throws a `ScoreFileError` naming
 * `fileName` when it can't be, and never gives a score with notes missing (Decision 6).
 */
export const openMscx = (text: string, fileName: string): string => {
    if (text.length > MAX_INFLATED_SCORE_BYTES) throw new ScoreFileError(SCORE_FILE_MESSAGES.tooLarge(fileName));
    try {
        const score = readMscx(text);
        const events = score.parts.flatMap(({ staves }) =>
            staves.flatMap(({ bars }) => bars.flatMap(({ voices }) => voices.flat()))
        );
        if (!events.some(({ notes }) => notes.length)) throw new ScoreFileError(SCORE_FILE_MESSAGES.noNotes(fileName));
        return toMusicXml(score);
    } catch (error) {
        throw asScoreFileError(error, fileName);
    }
};

/** The same for a .mscz, the zip that MuseScore saves by default. */
export const openMscz = async (bytes: Uint8Array, fileName: string): Promise<string> => {
    try {
        const main = readZipEntries(bytes).find(isMainScore);
        if (!main) throw new ScoreFileError(SCORE_FILE_MESSAGES.damagedMuseScore(fileName));
        return openMscx(decodeScoreText(await readZipEntry(bytes, main, MAX_INFLATED_SCORE_BYTES)), fileName);
    } catch (error) {
        throw asScoreFileError(error, fileName);
    }
};
