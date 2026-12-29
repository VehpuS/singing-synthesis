/**
 * A score file that can't be opened, with a message for people (openspec/changes/open-compressed-mxl, Decision 4).
 * `loadScore` shows it in the upload alert and keeps the current score; the agent tools pass it on as their error.
 */
export class ScoreFileError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ScoreFileError";
    }
}

/** The most an .mxl's score may inflate to, checked while inflating (Decision 4). */
export const MAX_INFLATED_SCORE_BYTES = 25 * 1024 * 1024;

const EXPORT_HINT = "export it as uncompressed MusicXML (.musicxml)";

/** The messages a compressed score or a song file can end in, each naming the file. */
export const SCORE_FILE_MESSAGES = {
    damaged: (fileName: string) =>
        `“${fileName}” looks like a compressed MusicXML file, but it's damaged. Download it again, or ${EXPORT_HINT}.`,
    noScore: (fileName: string) => `“${fileName}” has no MusicXML score inside.`,
    unsupported: (fileName: string) =>
        `“${fileName}” is compressed in a way this app can't open. ${EXPORT_HINT[0].toUpperCase()}${EXPORT_HINT.slice(1)}.`,
    tooLarge: (fileName: string) => `“${fileName}” holds a score over 25 MB, too large to open here.`,
    noInflater: () =>
        "This browser can't open compressed .mxl files. Update it, or export the score as uncompressed MusicXML (.musicxml).",
    // Songs from singing editors (openspec/changes/import-utau-projects, Decision 6).
    damagedSong: (fileName: string, editor: "UTAU" | "OpenUtau") =>
        `“${fileName}” looks like ${editor === "UTAU" ? "a UTAU song" : "an OpenUtau project"}, but it's damaged. Save it again in ${editor}.`,
    noNotes: (fileName: string) => `“${fileName}” has no notes to sing.`,
    // Scores from MuseScore (openspec/changes/open-musescore-files, Decision 6).
    damagedMuseScore: (fileName: string) =>
        `“${fileName}” looks like a MuseScore score, but it's damaged. Save it again in MuseScore.`,
    oldMuseScore: (fileName: string) =>
        `“${fileName}” was saved by an old version of MuseScore. Open it in MuseScore 3 or 4, save it again, and upload that file.`,
    unreadableMuseScore: (fileName: string) =>
        `“${fileName}” has something this app can't read yet. In MuseScore, export it as MusicXML (File → Export) and upload that file.`,
    noInflaterForMuseScore: (fileName: string) =>
        `This browser can't open “${fileName}”. Update it, or export the score from MuseScore as uncompressed MusicXML (.musicxml).`,
    songTooLarge: (fileName: string) => `“${fileName}” is too large to open here.`,
};
