import type { MusicXmlNoteEvent } from "../musicXmlParsing/types";
import { modifyLyricsForOddvoices } from "./lyricsHelpers";

/** A note that starts a syllable, as the score has it (openspec/changes/oddvoices-words-on-time). */
export interface LyricNote {
    /** How many of the lyrics' words are written on it: one, but for scores with two under one note ("in the"). */
    words: number;
    /** Whether its syllable goes on with the word of the note before ("tion" after "sta"). */
    continuesWord: boolean;
}

/** The notes that start a syllable, in order: one for each note oddvoices starts. */
export const lyricNotesOf = (noteEvents: MusicXmlNoteEvent[]): LyricNote[] =>
    noteEvents
        .filter((event) => !event.isRest && event.lyricsChanged)
        .map(({ lyrics, continuesWord }) => ({
            words: lyricPieces(modifyLyricsForOddvoices(lyrics ?? "")).length,
            continuesWord: Boolean(continuesWord),
        }));

/**
 * Lyrics as oddvoices takes them apart: at spaces and hyphens, without what has nothing to sing. A pronunciation between
 * slashes ("/hEloU/") is one piece.
 */
export const lyricPieces = (lyrics: string): string[] =>
    lyrics
        .split(/\s+/)
        .flatMap((word) =>
            word.startsWith("/") ? [word] : word.split("-").filter((piece) => /[\p{L}\p{N}']/u.test(piece))
        );

/**
 * The notes for lyrics that the user may have edited: a changed syllable is a word of its own, unless a hyphen joins it
 * ("sta-tion"). Undefined when the lyrics have another number of syllables than the score, so nothing says which goes
 * where: oddvoices then sings them as it reads them.
 */
export const lyricNotesFor = (
    lyrics: string,
    generatedLyrics: string,
    lyricNotes: readonly LyricNote[]
): readonly LyricNote[] | undefined => {
    if (lyrics === generatedLyrics) return lyricNotes;
    const pieces = lyrics.split(/\s+/).flatMap((word) => lyricPieces(word).map((text, i) => ({ text, joined: i > 0 })));
    const generated = lyricPieces(generatedLyrics);
    const inScore = lyricNotes.reduce((sum, { words }) => sum + words, 0);
    if (pieces.length !== inScore && pieces.length !== lyricNotes.length) return undefined;
    let next = 0;
    return lyricNotes.map((note) => {
        const words = pieces.length === inScore ? note.words : 1;
        const first = next;
        next += words;
        const isAsWritten = [first - 1, first].every((i) => pieces[i]?.text === generated[i]);
        return { words, continuesWord: pieces[first].joined || (note.continuesWord && isAsWritten) };
    });
};
