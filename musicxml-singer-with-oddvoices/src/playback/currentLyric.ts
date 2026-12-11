import type { MusicXmlLyricsEvent } from "../musicXmlParsing/types";

export interface TimedLyric {
    start: number;
    end: number;
    text: string;
}

/**
 * The part's lyrics as time ranges, sorted by start. A syllable lasts its duration when the score gives one,
 * otherwise until the next syllable starts (the last one: 3 s, as the old captions did).
 */
export function timedLyrics(events: readonly MusicXmlLyricsEvent[]): TimedLyric[] {
    const sung = events.filter((event) => event.lyric && Number.isFinite(event.time)).sort((a, b) => a.time - b.time);
    return sung.map((event, i) => {
        const next = sung[i + 1]?.time;
        const end = event.duration !== undefined ? event.time + event.duration : (next ?? event.time + 3);
        return { start: event.time, end, text: event.lyric!.trim() };
    });
}

/** The lyric sung at `position` seconds, found by binary search, or undefined between syllables. */
export function lyricAt(lyrics: readonly TimedLyric[], position: number): string | undefined {
    let low = 0;
    let high = lyrics.length - 1;
    let found = -1;
    while (low <= high) {
        const middle = (low + high) >> 1;
        if (lyrics[middle].start <= position) {
            found = middle;
            low = middle + 1;
        } else {
            high = middle - 1;
        }
    }
    if (found < 0) return undefined;
    const lyric = lyrics[found];
    return position < lyric.end ? lyric.text : undefined;
}
