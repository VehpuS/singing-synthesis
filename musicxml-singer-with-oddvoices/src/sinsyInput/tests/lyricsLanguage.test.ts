import { describe, expect, it } from "vitest";

import {
    guessLyricsLanguage,
    languageFromScript,
    lyricsLanguageCodes,
    scriptOf,
    sinsyLanguageForCode,
    wordLanguage,
} from "../lyricsLanguage";

// openspec/changes/sinsy-languages task 5.1.

describe("sinsyLanguageForCode", () => {
    it.each([
        ["he", "he"],
        ["HE", "he"],
        ["iw", "he"],
        ["es-MX", "es"],
        ["pt-BR", "pt-BR"],
        ["pt_br", "pt-BR"],
        ["zh", "cmn"],
        ["zh-Hans", "cmn"],
        ["zh-HK", "yue"],
        ["en", "en"],
        ["en-US", "en-US"],
        ["no", "nb"],
        ["xx", undefined],
        ["", undefined],
        [undefined, undefined],
    ])("%j sings as %j", (code, language) => {
        expect(sinsyLanguageForCode(code)).toBe(language);
    });
});

describe("languageFromScript", () => {
    it.each([
        ["שָׁלוֹם עֲלֵיכֶם", "he"],
        ["Пусть всегда будет солнце", "ru"],
        ["さくら さくら", "ja"],
        ["春の小川", "ja"],
        ["茉莉花", "cmn"],
        ["아리랑", "ko"],
        ["Καλημέρα", "el"],
        ["يا ليل", "ar"],
        ["वन्दे मातरम्", "hi"],
        ["Ave Maria", undefined],
        ["Cielito lindo", undefined],
        ["", undefined],
    ])("%j is %j", (lyrics, language) => {
        expect(languageFromScript(lyrics)).toBe(language);
    });

    it("goes by the writing system most of the letters use", () => {
        expect(languageFromScript("שָׁלוֹם שָׁלוֹם Ω")).toBe("he");
    });
});

describe("lyricsLanguageCodes", () => {
    it("reads xml:lang from lyric text, most used first", () => {
        const xml = '<lyric><text xml:lang="de">Stil</text></lyric><lyric><text xml:lang="la">A</text></lyric>'.concat(
            '<lyric><text xml:lang="la">ve</text></lyric><credit-words xml:lang="en">Title</credit-words>'
        );
        expect(lyricsLanguageCodes(xml)).toEqual(["la", "de"]);
    });
});

describe("guessLyricsLanguage", () => {
    it("takes the score's own xml:lang first", () => {
        expect(guessLyricsLanguage('<text xml:lang="es">can</text>', "can ta mos")).toBe("es");
    });

    it("skips an xml:lang Sinsy does not have, then goes by the writing system", () => {
        expect(guessLyricsLanguage('<text xml:lang="tlh">x</text>', "שָׁלוֹם")).toBe("he");
    });

    it("is English for Latin lyrics with no xml:lang, and for no lyrics", () => {
        expect(guessLyricsLanguage("<text>Sing</text>", "Sing we now")).toBe("en");
        expect(guessLyricsLanguage("", "")).toBe("en");
    });

    it("goes by the writing system most letters use, Latin included (5.4)", () => {
        expect(guessLyricsLanguage("", "Sing we now a שִׁיר of light")).toBe("en");
        expect(guessLyricsLanguage("", "שָׁלוֹם עֲלֵיכֶם הַלְלוּיָהּ amen")).toBe("he");
    });
});

describe("scriptOf", () => {
    it.each([
        ["Ave", "latin"],
        ["bạn", "latin"],
        ["שָׁלוֹם", "hebrew"],
        ["さくら", "cjk"],
        ["花", "cjk"],
        ["пе", "cyrillic"],
        ["?!", undefined],
    ])("%j is written in %j", (text, script) => {
        expect(scriptOf(text)).toBe(script);
    });
});

describe("wordLanguage (task 5.4)", () => {
    const latin = { script: "latin" };
    it.each([
        ["sing", "en", latin, undefined, "en"],
        ["שָׁ", "en", latin, undefined, "he"],
        ["さ", "es", latin, undefined, "ja"],
        ["花", "es", latin, undefined, "cmn"],
        ["Ha", "he", { script: "hebrew" }, undefined, "en"],
        ["שָׁ", "he", { script: "hebrew" }, undefined, "he"],
        ["пі", "uk", { script: "cyrillic" }, undefined, "uk"],
        ["sing", "en", latin, "de", "de"],
        ["sing", "en", { script: "latin", xmlLang: "de" }, "de", "en"],
        ["sing", "en", latin, "xx", "en"],
        ["?!", "he", latin, undefined, "he"],
    ])(
        "%j with %j chosen for %j and xml:lang %j is sung in %j",
        (syllable, baseLanguage, context, xmlLang, language) => {
            expect(wordLanguage({ syllable, baseLanguage, context, xmlLang })).toBe(language);
        }
    );
});
