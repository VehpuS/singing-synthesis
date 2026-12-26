import { singableNotes } from "./lyrics";
import { roundSong } from "./rounding";
import { oneAtATime, type Song } from "./song";
import { toMusicXml } from "./toMusicXml";

/**
 * A song from UTAU or OpenUtau as MusicXML text, the way .mxl files are unpacked, so everything after opening a file
 * stays as it is (openspec/changes/import-utau-projects, Decision 1). `readUst` and `readUstx` give the song. The app
 * doesn't open these files yet (section 3).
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
