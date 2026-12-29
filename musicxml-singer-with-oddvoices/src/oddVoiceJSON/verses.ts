import { Lyric, Measure, MeasureNote, OrderedXMLNode, TextNode } from "../musicXmlParsing/types";
import { isMeasureNote } from "../musicXmlParsing";
import { hasWords, lyricsByVerse } from "../musicXmlParsing/verseNumbers";
import { findChildByTagName, getAllChildren, getTextNode } from "../musicXmlParsing/xmlHelpers";

interface NoteVerses {
    note: MeasureNote;
    /** The measure's place in the order the score is sung in. */
    position: number;
    /** The note's lyric in each verse. */
    lyrics: Map<number, Lyric>;
    /** The verses that have words here, or hold a word over this note. */
    sungIn: number[];
}

/** The lyric each note is sung with, for each measure in the order they are sung. */
type SungLyrics = Array<Map<MeasureNote, Lyric>>;

/** The verse sung for `wanted` in a passage: that one, or, counting on from the passage's last, its first again. */
const verseFor = (wanted: number, notes: NoteVerses[]): number | undefined => {
    const verses = [...new Set(notes.flatMap(({ sungIn }) => sungIn))].sort((a, b) => a - b);
    return verses.includes(wanted) ? wanted : verses[(wanted - 1) % verses.length];
};

const chooseLyrics = (notes: NoteVerses[], wanted: number, chosen: SungLyrics): void => {
    const verse = verseFor(wanted, notes);
    if (verse === undefined) {
        // No words at all, but there may be empty lyrics, which hold the word before.
        for (const { note, position, lyrics } of notes)
            for (const lyric of lyrics.values()) chosen[position].set(note, lyric);
        return;
    }
    const measuresOfVerse = new Set(notes.filter((n) => n.sungIn.includes(verse)).map((n) => n.position));
    let withoutVerse: NoteVerses[] = [];
    const endStretch = () => {
        // A whole measure that only other verses sing is a passage of its own (a refrain, a second ending).
        if (withoutVerse.some((n) => n.sungIn.length > 0 && !measuresOfVerse.has(n.position))) {
            chooseLyrics(withoutVerse, wanted, chosen);
        }
        withoutVerse = [];
    };
    for (const noteVerses of notes) {
        const lyric = noteVerses.lyrics.get(verse);
        if (lyric) chosen[noteVerses.position].set(noteVerses.note, lyric);
        if (noteVerses.sungIn.includes(verse)) endStretch();
        else withoutVerse.push(noteVerses);
    }
    endStretch();
};

/**
 * The lyric each note of a part is sung with, when a score writes several verses under the same notes
 * (e2e-browser-tests F.15, sing-repeats-and-verses). `measures` are in the order they are sung, and `wantedVerses` gives
 * the verse for each. A note that the verse has no word for holds the word before, as in any melisma, except in a
 * passage where the verse has nothing for a whole measure or more, such as a refrain: that is sung with the words it
 * does have. Notes with no lyric aren't in the maps.
 */
export const findSungLyrics = (measures: Measure[], wantedVerses: number[]): SungLyrics => {
    const notesByVoice = new Map<string, NoteVerses[]>();
    measures.forEach((measure, position) => {
        // As in musicXMLToEvents: a note with no voice of its own is in the voice before it.
        let voice = "1";
        for (const child of getAllChildren(measure) as unknown[]) {
            voice =
                getTextNode(findChildByTagName(child, "voice") as OrderedXMLNode<string, TextNode> | undefined) ?? voice;
            if (!isMeasureNote(child) || findChildByTagName(child, "rest") || findChildByTagName(child, "grace")) continue;
            const lyrics = lyricsByVerse(child);
            const sungIn = [...lyrics].filter(([, lyric]) => hasWords(lyric)).map(([verse]) => verse);
            const notes = notesByVoice.get(voice) ?? [];
            notes.push({ note: child, position, lyrics, sungIn });
            notesByVoice.set(voice, notes);
        }
    });
    const chosen: SungLyrics = measures.map(() => new Map());
    for (const notes of notesByVoice.values()) {
        // Each time through is chosen on its own: what one verse holds must not join what the next one sings.
        let from = 0;
        notes.forEach(({ position }, i) => {
            const next = notes[i + 1];
            if (next && wantedVerses[next.position] === wantedVerses[position]) return;
            chooseLyrics(notes.slice(from, i + 1), wantedVerses[position], chosen);
            from = i + 1;
        });
    }
    return chosen;
};
