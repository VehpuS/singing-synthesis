import { Lyric, Measure, MeasureNote, OrderedXMLNode, TextNode } from "../musicXmlParsing/types";
import { isLyric, isMeasureNote } from "../musicXmlParsing";
import { findChildByTagName, getAllChildren, getAttributeValue, getTextNode } from "../musicXmlParsing/xmlHelpers";

interface NoteVerses {
    note: MeasureNote;
    measureIdx: number;
    /** The note's lyric in each verse, by verse number. */
    lyrics: Map<string, Lyric>;
    /** The verses that have words here, or hold a word over this note. */
    sungIn: string[];
}

const hasWords = (lyric: Lyric): boolean =>
    Boolean(
        getTextNode(findChildByTagName(lyric, "text") as OrderedXMLNode<string, TextNode> | undefined)?.trim() ||
            findChildByTagName(lyric, "extend")
    );

const readNoteVerses = (note: MeasureNote, measureIdx: number): NoteVerses => {
    const lyrics = new Map<string, Lyric>();
    for (const lyric of getAllChildren(note) as unknown[]) {
        if (!isLyric(lyric)) continue;
        const verse = getAttributeValue(lyric, "number") ?? "1";
        const sameVerse = lyrics.get(verse);
        if (!sameVerse || (!hasWords(sameVerse) && hasWords(lyric))) lyrics.set(verse, lyric);
    }
    return {
        note,
        measureIdx,
        lyrics,
        sungIn: [...lyrics].filter(([, lyric]) => hasWords(lyric)).map(([verse]) => verse),
    };
};

/** "2" comes before "10", and "part1verse1" before "part1verse2". */
const compareVerses = (a: string, b: string): number => a.localeCompare(b, "en", { numeric: true });

const chooseLyrics = (notes: NoteVerses[], chosen: Map<MeasureNote, Lyric>): void => {
    const verse = notes.flatMap(({ sungIn }) => sungIn).sort(compareVerses)[0];
    if (verse === undefined) {
        // No words at all, but there may be empty lyrics, which hold the word before.
        for (const { note, lyrics } of notes) for (const lyric of lyrics.values()) chosen.set(note, lyric);
        return;
    }
    const measuresOfVerse = new Set(notes.filter((n) => n.sungIn.includes(verse)).map((n) => n.measureIdx));
    let withoutVerse: NoteVerses[] = [];
    const endStretch = () => {
        // A whole measure that only other verses sing is a passage of its own (a refrain, a second ending).
        if (withoutVerse.some((n) => n.sungIn.length > 0 && !measuresOfVerse.has(n.measureIdx))) {
            chooseLyrics(withoutVerse, chosen);
        }
        withoutVerse = [];
    };
    for (const noteVerses of notes) {
        const lyric = noteVerses.lyrics.get(verse);
        if (lyric) chosen.set(noteVerses.note, lyric);
        if (noteVerses.sungIn.includes(verse)) endStretch();
        else withoutVerse.push(noteVerses);
    }
    endStretch();
};

/**
 * The lyric each note of a part is sung with, when a score writes several verses under the same notes
 * (e2e-browser-tests F.15). Each voice sings its first verse. A note that the first verse has no word for holds the
 * word before, as in any melisma, except in a passage with no first verse for a whole measure or more, such as a
 * refrain or a second ending: that is sung with the first verse it does have. Notes with no lyric aren't in the map.
 */
export const findSungLyrics = (measures: Measure[]): Map<MeasureNote, Lyric> => {
    const notesByVoice = new Map<string, NoteVerses[]>();
    measures.forEach((measure, measureIdx) => {
        // As in musicXMLToEvents: a note with no voice of its own is in the voice before it.
        let voice = "1";
        for (const child of getAllChildren(measure) as unknown[]) {
            voice =
                getTextNode(findChildByTagName(child, "voice") as OrderedXMLNode<string, TextNode> | undefined) ?? voice;
            if (!isMeasureNote(child) || findChildByTagName(child, "rest") || findChildByTagName(child, "grace")) continue;
            const notes = notesByVoice.get(voice) ?? [];
            notes.push(readNoteVerses(child, measureIdx));
            notesByVoice.set(voice, notes);
        }
    });
    const chosen = new Map<MeasureNote, Lyric>();
    for (const notes of notesByVoice.values()) chooseLyrics(notes, chosen);
    return chosen;
};
