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
// Japanese is checked before Chinese: Japanese mixes kana with the Han characters Chinese uses. Kana and Han are one
// writing system ("cjk") when telling a word's language from the lyrics around it (`wordLanguage`).
const SCRIPTS: Array<[RegExp, string, string]> = [
    [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, "ja", "cjk"],
    [/\p{Script=Han}/u, "cmn", "cjk"],
    [/\p{Script=Hangul}/u, "ko", "hangul"],
    [/\p{Script=Hebrew}/u, "he", "hebrew"],
    [/\p{Script=Arabic}/u, "ar", "arabic"],
    [/\p{Script=Cyrillic}/u, "ru", "cyrillic"],
    [/\p{Script=Greek}/u, "el", "greek"],
    [/\p{Script=Armenian}/u, "hy", "armenian"],
    [/\p{Script=Georgian}/u, "ka", "georgian"],
    [/\p{Script=Thai}/u, "th", "thai"],
    [/\p{Script=Devanagari}/u, "hi", "devanagari"],
    [/\p{Script=Bengali}/u, "bn", "bengali"],
    [/\p{Script=Gurmukhi}/u, "pa", "gurmukhi"],
    [/\p{Script=Gujarati}/u, "gu", "gujarati"],
    [/\p{Script=Oriya}/u, "or", "oriya"],
    [/\p{Script=Tamil}/u, "ta", "tamil"],
    [/\p{Script=Telugu}/u, "te", "telugu"],
    [/\p{Script=Kannada}/u, "kn", "kannada"],
    [/\p{Script=Malayalam}/u, "ml", "malayalam"],
    [/\p{Script=Sinhala}/u, "si", "sinhala"],
    [/\p{Script=Myanmar}/u, "my", "myanmar"],
    [/\p{Script=Ethiopic}/u, "am", "ethiopic"],
    [/\p{Script=Cherokee}/u, "chr", "cherokee"],
];

const LATIN = /\p{Script=Latin}/u;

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

/** The writing system most of the text's letters use ("latin", "hebrew", "cjk" and so on), or undefined for none. */
export const scriptOf = (text: string): string | undefined => {
    const counts = new Map<string, number>();
    for (const char of text) {
        const script = LATIN.test(char) ? "latin" : SCRIPTS.find(([pattern]) => pattern.test(char))?.[2];
        if (script) counts.set(script, (counts.get(script) ?? 0) + 1);
    }
    let best: string | undefined;
    for (const [script, count] of counts) if (!best || count > counts.get(best)!) best = script;
    return best;
};

/** The writing system a language is known to be written in: English in Latin letters, Hebrew in Hebrew and so on. */
const scriptOfLanguage = (language: string): string | undefined =>
    SINSY_LANGUAGES[language]?.dictionary === "en" ? "latin" : SCRIPTS.find(([, known]) => known === language)?.[2];

/**
 * What the score's lyrics are mostly written in, for telling each word's language (`wordLanguage`): the writing system
 * most of the letters use, and the `xml:lang` most of the lyrics carry.
 */
export interface LyricsContext {
    script?: string;
    xmlLang?: string;
}

/**
 * The language one word is sung in, for songs in more than one language (sinsy-languages task 5.4). A language the
 * score names for the word (`xml:lang`) comes first, unless it is the one most of the lyrics carry, which the chosen
 * language replaces. Otherwise a word in the writing system most of the lyrics use is sung in the chosen language, and
 * a word in another writing system in that writing system's language: Hebrew letters in Hebrew, Latin letters in
 * English.
 */
export const wordLanguage = ({
    syllable,
    xmlLang,
    baseLanguage,
    context = {},
}: {
    syllable: string;
    xmlLang?: string;
    baseLanguage: string;
    context?: LyricsContext;
}): string => {
    const tagged = xmlLang && xmlLang !== context.xmlLang ? sinsyLanguageForCode(xmlLang) : undefined;
    if (tagged) return tagged;
    const script = scriptOf(syllable);
    // A language known to be written in one writing system says what it was chosen for, whatever most lyrics use.
    const baseScript = scriptOfLanguage(baseLanguage) ?? context.script;
    if (!script || !baseScript || script === baseScript) return baseLanguage;
    if (script === "latin") return DEFAULT_LYRICS_LANGUAGE;
    return languageFromScript(syllable) ?? baseLanguage;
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
    // Latin letters count too: an English song with one Hebrew word is still English (its Hebrew word is sung in
    // Hebrew by `wordLanguage`).
    if (scriptOf(lyrics) === "latin") return DEFAULT_LYRICS_LANGUAGE;
    return languageFromScript(lyrics) ?? DEFAULT_LYRICS_LANGUAGE;
};
