import { describe, expect, it } from "vitest";
import { ODDVOICES_VOWELS, xsampaSyllable } from "./ipaToXsampa";
// What the Sinsy module's sinsy_phonemes gave (Dec 22, eSpeak NG 1.52) for the language demos' syllables and others in
// Greek, Arabic, Italian and French: { voice: { syllable: IPA } }.
import samples from "./espeakSyllableSamples.json";

// oddvoices' phonemes and aliases (its cpp/src/g2p.cpp, k_allPhonemes and k_phonemeAliases), and its reading of a
// /.../ pronunciation: the longest name that matches, again and again (parsePronunciation).
const ODDVOICES_NAMES = [
    ...["l", "r", "j", "w", "m", "n", "N", "h", "k", "g", "p", "b", "t", "d", "tS", "dZ", "f", "v", "T", "D"],
    ...["s", "z", "S", "Z", "{}", "@`", "A", "I", "E", "@", "u", "U", "i", "oU", "eI", "aI", "OI", "aU", "_"],
    ...["V", "3`", "O", "&", "{", "Or", "?", " "],
].sort((a, b) => b.length - a.length);
const oddvoicesReading = (pronunciation: string) => {
    const out: string[] = [];
    let rest = pronunciation;
    while (rest) {
        const name = ODDVOICES_NAMES.find((n) => rest.startsWith(n));
        if (!name) throw new Error(`oddvoices can't read "${rest}"`);
        out.push(name);
        rest = rest.slice(name.length);
    }
    return out;
};

// Syllables eSpeak spells out letter by letter, or that have no vowel: sung as today instead.
const UNSINGABLE = ["el ά", "es rrí", "ja ん"];

const all = Object.entries(samples as Record<string, Record<string, string>>).flatMap(([voice, syllables]) =>
    Object.entries(syllables).map(([syllable, ipa]) => ({ key: `${voice} ${syllable}`, ipa })),
);

describe("xsampaSyllable", () => {
    it.each(all)("maps every symbol eSpeak gives for $key ($ipa)", ({ ipa }) => {
        expect(xsampaSyllable(ipa).unmapped).toEqual([]);
    });

    it.each(all.filter(({ key }) => !UNSINGABLE.includes(key)))(
        "gives $key ($ipa) exactly one vowel, read back by oddvoices as written",
        ({ ipa }) => {
            const { phonemes } = xsampaSyllable(ipa);
            expect(phonemes).toBeDefined();
            expect(phonemes!.filter((p) => ODDVOICES_VOWELS.has(p))).toHaveLength(1);
            expect(oddvoicesReading(phonemes!.join(""))).toEqual(phonemes);
        },
    );

    it.each(UNSINGABLE)("gives up on %s, which is spelled out or has no vowel", (key) => {
        const ipa = all.find((sample) => sample.key === key)!.ipa;
        expect(xsampaSyllable(ipa).phonemes).toBeUndefined();
    });

    it.each([
        ["Hebrew שָׁ", "ʃ|ˈa", ["S", "A"]],
        ["Hebrew חַג", "χ|ˈa|ɡ", ["h", "A", "g"]],
        ["Russian я", "ˈja", ["j", "A"]],
        ["Russian ню", 'nʲ|ˈu"', ["n", "u"]],
        ["Mandarin 家, a glide in one phoneme", "tɕ|ˈiɑ5|", ["tS", "j", "A"]],
        ["Mandarin 唱, eSpeak's own spelling", "ts.h|ˈɑ5|ŋ|", ["tS", "A", "N"]],
        ["Japanese く", "k|ˈɯᵝ", ["k", "u"]],
        ["Japanese ひ", "ç|ˈi", ["h", "i"]],
        ["Japanese ら", "ɽ|ˈä", ["r", "A"]],
        ["German nacht", "n|ˈa|x|t", ["n", "A", "h", "t"]],
        ["German freu", "f|r|ˈɔø", ["f", "r", "OI"]],
        ["German zeit", "ts|ˈaɪ|t", ["t", "s", "aI", "t"]],
        ["French chan, nasal vowel", "ʃ|ˈɑ̃", ["S", "A"]],
        ["Italian ciao, two vowels as a diphthong", "tʃ|ˈa|o", ["tS", "aU"]],
        ["Italian mio, the unstressed vowel dropped", "m|ˈi||o", ["m", "i"]],
        ["Spanish nues", "n|w|ˈe|s", ["n", "w", "E", "s"]],
        ["Arabic لَي", "l|a|ˌi", ["l", "aI"]],
        ["Hebrew אֵל, glottal stop dropped", "ʔ|ˈe|l", ["E", "l"]],
    ])("maps %s", (_, ipa, expected) => {
        expect(xsampaSyllable(ipa as string).phonemes).toEqual(expected);
    });

    it("drops and reports a symbol it doesn't know", () => {
        expect(xsampaSyllable("k|ˈa|ʘ")).toEqual({ phonemes: ["k", "A"], unmapped: ["ʘ"] });
    });

    it("gives up on an empty answer (an unknown voice) and on two words", () => {
        expect(xsampaSyllable("").phonemes).toBeUndefined();
        expect(xsampaSyllable("ˌa|l|f|a t|ˈo|n|o|s").phonemes).toBeUndefined();
    });
});
