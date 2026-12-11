import { describe, expect, it } from "vitest";

import type { MusicXmlLyricsEvent } from "../musicXmlParsing/types";
import { lyricAt, timedLyrics } from "./currentLyric";

const event = (time: number, lyric?: string, duration?: number): MusicXmlLyricsEvent => ({
    time,
    lyric,
    duration,
    partIdx: 0,
    partName: "Soprano",
    measureIdx: 0,
    voice: 1,
    chordLevel: 1,
});

describe("current lyric", () => {
    const lyrics = timedLyrics([event(13, "ri-"), event(12, "glo-", 1), event(14.5, "a", 1), event(20, "")]);

    it("shows the syllable sung at the position (spec: Following lyrics)", () => {
        expect(lyricAt(lyrics, 12.5)).toBe("glo-");
        expect(lyricAt(lyrics, 13)).toBe("ri-");
        expect(lyricAt(lyrics, 15)).toBe("a");
    });

    it("shows nothing before the first syllable, after a syllable ends, or after the last", () => {
        expect(lyricAt(lyrics, 11.9)).toBeUndefined();
        expect(lyricAt(lyrics, 15.5)).toBeUndefined();
        expect(lyricAt(lyrics, 30)).toBeUndefined();
    });

    it("sorts by time, drops events without words, and lasts until the next syllable without a duration", () => {
        expect(lyrics).toEqual([
            { start: 12, end: 13, text: "glo-" },
            { start: 13, end: 14.5, text: "ri-" },
            { start: 14.5, end: 15.5, text: "a" },
        ]);
        expect(timedLyrics([event(1, "la")])).toEqual([{ start: 1, end: 4, text: "la" }]);
        expect(lyricAt([], 1)).toBeUndefined();
    });
});
