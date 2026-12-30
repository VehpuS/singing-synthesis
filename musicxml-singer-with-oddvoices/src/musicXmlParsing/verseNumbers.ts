import { Lyric, MeasureNote, OrderedXMLNode, TextNode } from "./types";
import { findChildByTagName, getAllChildren, getAttributeValue, getTagName, getTextNode } from "./xmlHelpers";

const isLyric = (el: unknown): el is Lyric => getTagName(el) === "lyric";

/** Whether a lyric has words, or holds a word of its verse over the note (`<extend/>`). */
export const hasWords = (lyric: Lyric): boolean =>
    Boolean(
        getTextNode(findChildByTagName(lyric, "text") as OrderedXMLNode<string, TextNode> | undefined)?.trim() ||
            findChildByTagName(lyric, "extend")
    );

/** A lyric's verse: the number in its `number`, which some programs write as "part1verse2", or 1 when it gives none. */
export const verseOf = (lyric: Lyric): number =>
    Number(/(\d+)\D*$/.exec(getAttributeValue(lyric, "number") ?? "")?.[1] ?? 1);

/** A note's lyrics by verse (`verseOf`). Of two lyrics for one verse, the first with words counts. */
export const lyricsByVerse = (note: MeasureNote): Map<number, Lyric> => {
    const lyrics = new Map<number, Lyric>();
    for (const lyric of getAllChildren(note) as unknown[]) {
        if (!isLyric(lyric)) continue;
        const verse = verseOf(lyric);
        const sameVerse = lyrics.get(verse);
        if (!sameVerse || (!hasWords(sameVerse) && hasWords(lyric))) lyrics.set(verse, lyric);
    }
    return lyrics;
};
