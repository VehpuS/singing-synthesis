// The language a score's lyrics are sung in by Sinsy (openspec/changes/sinsy-languages, design Decision 3, task 5.1).
// Guessed when the score is read: a language the score names on its lyrics (`<text xml:lang="...">`), then the
// writing system of the lyrics, then English.

import { SINSY_LANGUAGES } from "../sinsy/sinsyDictionaries";

/** The language Sinsy sings when nothing says otherwise. */
export const DEFAULT_LYRICS_LANGUAGE = "en";

// Codes a score may use for a language eSpeak NG names otherwise.
const ALIASES: Record<string, string> = {
    zh: "cmn",
    "zh-cn": "cmn",
    "zh-hans": "cmn",
    "zh-tw": "cmn",
    "zh-hant": "cmn",
    "zh-hk": "yue",
    iw: "he",
    no: "nb",
    "en-gb": "en",
    "en-us": "en-US",
    "pt-pt": "pt",
    "es-es": "es",
};

/** The Sinsy language for a language code such as "he", "es-MX" or "zh-Hans", or undefined when Sinsy has none. */
export const sinsyLanguageForCode = (code: string | undefined): string | undefined => {
    const lower = code?.trim().toLowerCase().replace(/_/g, "-");
    if (!lower) return undefined;
    const byLower = new Map(Object.keys(SINSY_LANGUAGES).map((key) => [key.toLowerCase(), key]));
    const subtags = lower.split("-");
    // The longest match first: "pt-br" before "pt".
    for (let n = subtags.length; n > 0; n--) {
        const candidate = subtags.slice(0, n).join("-");
        const found = ALIASES[candidate] ?? byLower.get(candidate);
        if (found) return found;
    }
    return undefined;
};

// Writing systems that point to one language. Latin script says nothing (English, Spanish and Vietnamese share it).
// Japanese is checked before Chinese: Japanese mixes kana with the Han characters Chinese uses.
const SCRIPTS: Array<[RegExp, string]> = [
    [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, "ja"],
    [/\p{Script=Han}/u, "cmn"],
    [/\p{Script=Hangul}/u, "ko"],
    [/\p{Script=Hebrew}/u, "he"],
    [/\p{Script=Arabic}/u, "ar"],
    [/\p{Script=Cyrillic}/u, "ru"],
    [/\p{Script=Greek}/u, "el"],
    [/\p{Script=Armenian}/u, "hy"],
    [/\p{Script=Georgian}/u, "ka"],
    [/\p{Script=Thai}/u, "th"],
    [/\p{Script=Devanagari}/u, "hi"],
    [/\p{Script=Bengali}/u, "bn"],
    [/\p{Script=Gurmukhi}/u, "pa"],
    [/\p{Script=Gujarati}/u, "gu"],
    [/\p{Script=Oriya}/u, "or"],
    [/\p{Script=Tamil}/u, "ta"],
    [/\p{Script=Telugu}/u, "te"],
    [/\p{Script=Kannada}/u, "kn"],
    [/\p{Script=Malayalam}/u, "ml"],
    [/\p{Script=Sinhala}/u, "si"],
    [/\p{Script=Myanmar}/u, "my"],
    [/\p{Script=Ethiopic}/u, "am"],
    [/\p{Script=Cherokee}/u, "chr"],
];

/** The language a writing system points to, from the lyrics' letters, or undefined for Latin or no letters. */
export const languageFromScript = (lyrics: string): string | undefined => {
    const counts = new Map<string, number>();
    for (const char of lyrics) {
        const match = SCRIPTS.find(([pattern]) => pattern.test(char));
        if (match) counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
    }
    // Any kana makes Han characters Japanese.
    if (counts.has("ja") && counts.has("cmn")) {
        counts.set("ja", counts.get("ja")! + counts.get("cmn")!);
        counts.delete("cmn");
    }
    let best: string | undefined;
    for (const [language, count] of counts) if (!best || count > counts.get(best)!) best = language;
    return best;
};

/** The `xml:lang` values a MusicXML score gives its lyric text, most used first. */
export const lyricsLanguageCodes = (musicXml: string): string[] => {
    const counts = new Map<string, number>();
    for (const [, code] of musicXml.matchAll(/<text\b[^>]*\bxml:lang\s*=\s*["']([^"']+)["']/g)) {
        counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([code]) => code);
};

/** The language Sinsy sings a score's lyrics in: the score's own `xml:lang`, then the lyrics' writing system, then English. */
export const guessLyricsLanguage = (musicXml: string, lyrics: string): string => {
    for (const code of lyricsLanguageCodes(musicXml)) {
        const language = sinsyLanguageForCode(code);
        if (language) return language;
    }
    return languageFromScript(lyrics) ?? DEFAULT_LYRICS_LANGUAGE;
};
