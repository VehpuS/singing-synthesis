// eSpeak NG's pronunciation of a syllable, mapped onto the 39 phonemes oddvoices sings
// (openspec/changes/oddvoices-other-scripts, design Decision 2).
//
// The input is what the Sinsy module's `sinsy_phonemes` gives: IPA with "|" between phonemes, stress marks before the
// stressed vowel, length marks, tone digits (Mandarin) and a few of eSpeak's own spellings ("s." for "ʂ"). The output
// is the syllable's oddvoices phonemes in X-SAMPA, with exactly one vowel, for oddvoices' /.../ pronunciations
// (its docs/usage.md). Each sound goes to the nearest English one; anything not in the table is dropped and reported.

/** The vowels oddvoices sings (its python/oddvoices/phonology.py, VOWELS), diphthongs included. */
export const ODDVOICES_VOWELS: ReadonlySet<string> = new Set([
    "{}",
    "@`",
    "A",
    "I",
    "E",
    "@",
    "u",
    "U",
    "i",
    "oU",
    "eI",
    "aI",
    "OI",
    "aU",
]);

/** Each eSpeak IPA symbol, after marks are stripped, and the oddvoices phonemes it becomes. */
const IPA_TO_XSAMPA: Readonly<Record<string, readonly string[]>> = {
    // Vowels. Those English lacks take its steadiest near neighbour.
    a: ["A"],
    ä: ["A"],
    ɑ: ["A"],
    ɒ: ["A"],
    ɔ: ["A"],
    æ: ["{}"],
    ɐ: ["@"],
    ʌ: ["@"],
    ə: ["@"],
    ɘ: ["@"],
    ɜ: ["@"],
    ɤ: ["@"],
    ɚ: ["@`"],
    ɝ: ["@`"],
    e: ["E"],
    ɛ: ["E"],
    ø: ["E"],
    œ: ["E"],
    i: ["i"],
    y: ["i"],
    ɪ: ["I"],
    ʏ: ["I"],
    ɨ: ["I"],
    o: ["oU"],
    ɵ: ["oU"],
    u: ["u"],
    ɯ: ["u"],
    ʉ: ["u"],
    ʊ: ["U"],
    // Diphthongs eSpeak writes as one phoneme.
    aɪ: ["aI"],
    ai: ["aI"],
    aʊ: ["aU"],
    au: ["aU"],
    ɑu: ["aU"],
    eɪ: ["eI"],
    ei: ["eI"],
    oʊ: ["oU"],
    ou: ["oU"],
    əʊ: ["oU"],
    ɔɪ: ["OI"],
    oi: ["OI"],
    ɔy: ["OI"],
    ɔø: ["OI"],
    // Consonants.
    b: ["b"],
    β: ["b"],
    d: ["d"],
    ð: ["D"],
    f: ["f"],
    ɸ: ["f"],
    g: ["g"],
    ɡ: ["g"],
    ɣ: ["g"],
    ɟ: ["g"],
    ɢ: ["g"],
    h: ["h"],
    ɦ: ["h"],
    x: ["h"],
    χ: ["h"],
    ħ: ["h"],
    ʕ: ["h"],
    ç: ["h"],
    j: ["j"],
    ʝ: ["j"],
    k: ["k"],
    c: ["k"],
    q: ["k"],
    l: ["l"],
    ɫ: ["l"],
    ɬ: ["l"],
    ɮ: ["l"],
    ʎ: ["l", "j"],
    m: ["m"],
    ɱ: ["m"],
    n: ["n"],
    ɲ: ["n", "j"],
    ŋ: ["N"],
    ɴ: ["N"],
    p: ["p"],
    r: ["r"],
    ɾ: ["r"],
    ɽ: ["r"],
    ʁ: ["r"],
    ʀ: ["r"],
    ɹ: ["r"],
    ɻ: ["r"],
    s: ["s"],
    ʃ: ["S"],
    ɕ: ["S"],
    ʂ: ["S"],
    "s.": ["S"],
    t: ["t"],
    θ: ["T"],
    v: ["v"],
    ʋ: ["v"],
    w: ["w"],
    ʍ: ["w"],
    ɥ: ["w"],
    ɰ: ["w"],
    z: ["z"],
    ʒ: ["Z"],
    ʑ: ["Z"],
    ʐ: ["Z"],
    "z.": ["Z"],
    tʃ: ["tS"],
    tɕ: ["tS"],
    ʈʂ: ["tS"],
    "ts.": ["tS"],
    dʒ: ["dZ"],
    dʑ: ["dZ"],
    ɖʐ: ["dZ"],
    "dz.": ["dZ"],
    ts: ["t", "s"],
    dz: ["d", "z"],
    // The glottal stop is a break, which oddvoices has no phoneme for inside a word.
    ʔ: [],
};

/** Pairs of vowels oddvoices sings as one of its diphthongs. */
const DIPHTHONGS: Readonly<Record<string, string>> = {
    "A i": "aI",
    "A I": "aI",
    "A u": "aU",
    "A U": "aU",
    "A oU": "aU",
    "E i": "eI",
    "E I": "eI",
    "oU i": "OI",
    "oU I": "OI",
    "oU u": "oU",
    "oU U": "oU",
};

/** A close vowel before another vowel in the same syllable is sung as a glide (Mandarin "iɑ", Spanish "ue"). */
const GLIDES: Readonly<Record<string, string>> = { i: "j", I: "j", u: "w", U: "w" };

/** More vowels than this after diphthongs and glides means eSpeak spelled the syllable out (letter names). */
const MAX_VOWELS = 2;

const STRESS = /[ˈˌ]/;
// Length, tone digits, eSpeak's "-" and '"' marks, modifier letters (palatalised "ʲ", aspirated "ʰ", "ᵝ" ...) and
// combining marks (nasal "̃", lowered "̞", ties).
const MARKS = /[ːˑ0-9\-"ʲʰʷˠˤᵝ]|\p{M}/gu;

const symbols = Object.keys(IPA_TO_XSAMPA).sort((a, b) => b.length - a.length);

/** One eSpeak phoneme onto oddvoices phonemes, longest table entries first; unknown characters are reported. */
const mapPhoneme = (phoneme: string, unmapped: string[]): string[] => {
    let rest = phoneme.replace(MARKS, "");
    // "tɕh", "ts.h": a final "h" on a stop or affricate is aspiration.
    if (rest.length > 1 && rest.endsWith("h") && !(rest in IPA_TO_XSAMPA)) rest = rest.slice(0, -1);
    const out: string[] = [];
    while (rest) {
        const symbol = symbols.find((s) => rest.startsWith(s));
        if (symbol) {
            out.push(...IPA_TO_XSAMPA[symbol]);
            rest = rest.slice(symbol.length);
        } else {
            const [character] = rest;
            unmapped.push(character);
            rest = rest.slice(character.length);
        }
    }
    return out;
};

export interface XsampaSyllable {
    /** The syllable's oddvoices phonemes with exactly one vowel, or undefined if eSpeak's answer can't be sung as one. */
    phonemes: string[] | undefined;
    /** IPA characters that are not in the table, dropped. */
    unmapped: string[];
}

/** Maps `sinsy_phonemes`' answer for one syllable onto oddvoices phonemes with exactly one vowel. */
export const xsampaSyllable = (ipa: string): XsampaSyllable => {
    const unmapped: string[] = [];
    // eSpeak reading the syllable as two words (letter names, "ά" as "alpha tonos") can't be sung on one note.
    if (ipa.trim().includes(" ")) return { phonemes: undefined, unmapped };
    // `part` numbers eSpeak's phonemes: a diphthong like Mandarin "iɑ" is one phoneme, stressed as a whole.
    const sounds: { phoneme: string; stressed: boolean; part: number }[] = [];
    ipa.split("|").forEach((text, part) => {
        const stressed = STRESS.test(text);
        for (const phoneme of mapPhoneme(text.replace(/[ˈˌ]/g, ""), unmapped)) sounds.push({ phoneme, stressed, part });
    });
    // Two vowels next to each other: one diphthong, or a glide and a vowel.
    const merged: typeof sounds = [];
    for (const sound of sounds) {
        const previous = merged[merged.length - 1];
        if (previous && ODDVOICES_VOWELS.has(previous.phoneme) && ODDVOICES_VOWELS.has(sound.phoneme)) {
            const diphthong = DIPHTHONGS[`${previous.phoneme} ${sound.phoneme}`];
            if (diphthong) {
                merged[merged.length - 1] = {
                    ...previous,
                    phoneme: diphthong,
                    stressed: previous.stressed || sound.stressed,
                };
                continue;
            }
            const glide = GLIDES[previous.phoneme];
            if (glide && (!previous.stressed || previous.part === sound.part)) {
                merged[merged.length - 1] = { ...previous, phoneme: glide, stressed: false };
                merged.push(sound);
                continue;
            }
        }
        merged.push(sound);
    }
    const vowels = merged.filter((sound) => ODDVOICES_VOWELS.has(sound.phoneme));
    if (vowels.length === 0 || vowels.length > MAX_VOWELS) return { phonemes: undefined, unmapped };
    // Two vowels left: the stressed one is sung, the other dropped.
    const kept = vowels.find((sound) => sound.stressed) ?? vowels[0];
    const phonemes = merged
        .filter((sound) => !ODDVOICES_VOWELS.has(sound.phoneme) || sound === kept)
        .map((s) => s.phoneme);
    return { phonemes, unmapped };
};
