import type { OpenedScore } from "..";
import { singableNotes } from "./lyrics";
import { importNote } from "./omitted";
import { readUst, type ReadSong } from "./readUst";
import { readUstx } from "./readUstx";
import { roundSong } from "./rounding";
import { oneAtATime, type Song } from "./song";
import { toMusicXml } from "./toMusicXml";

/**
 * A song from UTAU or OpenUtau as MusicXML text, the way .mxl files are unpacked, so everything after opening a file
 * stays as it is (openspec/changes/import-utau-projects, Decision 1).
 */
export const songToMusicXml = (song: Song): string => {
    const rounded = roundSong({
        ...song,
        tracks: song.tracks.map((track) => ({ ...track, notes: oneAtATime(track.notes) })),
    });
    return toMusicXml({
        ...rounded,
        tracks: rounded.tracks.map((track) => ({ name: track.name, notes: singableNotes(track) })),
    });
};

const opened = ({ song, omitted }: ReadSong): OpenedScore => ({
    musicXml: songToMusicXml(song),
    importNote: importNote(omitted),
});

/** Opens a UTAU song from its bytes. Throws a `ScoreFileError` when it can't be. */
export const openUst = (bytes: Uint8Array, fileName: string): OpenedScore => opened(readUst(bytes, fileName));

/** Opens an OpenUtau project from its text. Throws a `ScoreFileError` when it can't be. */
export const openUstx = (text: string, fileName: string): OpenedScore => opened(readUstx(text, fileName));
