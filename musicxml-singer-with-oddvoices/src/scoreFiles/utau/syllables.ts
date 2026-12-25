// English words split into sung syllables (openspec/changes/import-utau-projects, design Decision 5, step 5). OpenUtau
// songs write whole words and continue them over "+" notes, and OddVoices sings one syllable a note, so the number of
// syllables matters most. Spelling rules cover most words; `KNOWN` holds common ones that break them.

/** Common words the rules get wrong, as they are split. */
const KNOWN = new Map(
    `al-li-ance ar-gue ar-gued ar-gues be-hav-ior busi-ness busi-ness-es bye can-yon can-yons cha-os choc-olate
    colo-nel com-ple-ment crea-ture crea-tures di-et dye e'er el-e-ment el-e-ments Eu-ro-pe-an eve-ning
    eve-nings eye eyes gen-u-ine gi-ant gi-ants good-bye i-deal im-ple-ment law-yer law-yers lin-e-ar may-be
    more-o-ver mu-se-um na-ked ne'er nine-ty nu-cle-ar o'er par-lia-ment peo-ple peo-ples pre-mier real real-ly
    rec-i-pe safe-ty sol-dier sol-diers sup-ple-ment Wednes-day who-ev-er wick-ed`
        .toLowerCase()
        .split(/\s+/)
        .map((word) => [word.replace(/-/g, ""), word.split("-")] as const)
);

/** Consonants that start a syllable together, beside the pairs written for one sound. */
const ONSETS = new Set(
    (
        "bl br cl cr dr fl fr gl gr pl pr tr tw qu wr kn ch sh th ph wh gh " + "chr phr shr thr scr spl spr str squ"
    ).split(" ")
);

/** Where a vowel written right after another starts a syllable of its own. */
const HIATUS = [
    // go-ing, be-ing, try-ing, play-ing, know-ing; an-y-one, cry-er
    /(?<=[aeiouyw])ing/g,
    /(?<=[^aeiou]y)[aeiou]/g,
    // ra-di-o, pi-an-o, vi-o-lin, but na-tion, spe-cial, un-ion, mil-lion, fash-ion, mar-riage
    /(?<=(?<!ll|sh)(?<![tscgxn])i)(?!age)[ao]/g,
    // as-so-ci-ate, ne-go-ti-a-tion
    /(?<=[ct]i)a(?=t[ei])/g,
    // sta-di-um, va-ri-ous, but pre-cious
    /(?<=[^aeiou]i)um/g,
    /(?<=[^aeioutscgx]i)ou/g,
    // sci-ence, qui-et, so-ci-e-ty, ex-pe-ri-ence, ear-li-er, hap-pi-est
    /(?<=^(sc|qu|cl|al)i|(?<![tcs])i(?=ence|ency))e(?=[nt])/g,
    /(?<=i)e(?=ty)/g,
    /(?<=[aeiouy][^aeiou]+i)e(?=(r|rs|st)$)/g,
    // vid-e-o, the-o-ry, but gor-geous
    /(?<=[^aeioug]e)o(?!us)/g,
    // cre-ate, i-de-a, ar-e-a, the-a-ter, re-al, re-act, but reach
    /(?<=^(cre(?!am)|ide|are|the(?=at)|re(?=al(?!m)|ac(?!h))))a/g,
    // ac-tu-al, cru-el, in-flu-ence, con-tin-u-ous, but lan-guage
    /(?<=[^aeiougq]u)(a|ou|e(?=l|n[ct]))/g,
    // ru-in, su-i-cide, po-em, po-et
    /(?<=^(ru|flu|su))i(?=[ncd])/g,
    /(?<=po)e(?=[mt])/g,
    // play-er, flow-er, roy-al
    /(?<=[aeo][yw])(e(?=rs?$)|al)/g,
];

/** Vowels between consonants that are written and not sung. */
const SILENT = [
    // love, loved, loves, love's, but lit-tle, cen-tre, hun-dred, wait-ed, watch-es
    /(?<!^[^aeiouy]*)(?<![^aeiouylrw'][lr])(?<=[^aeiouy])e(?='|$)/,
    /(?<!^[^aeiouy]*)(?<![^aeiouylrw'][lr])(?<=[^aeiouyszxcgh]|th|[aeo]y)e(?=s$)/,
    /(?<!^[^aeiouy]*)(?<![^aeiouylrw'][lr])(?<=[^aeiouytd]|[aeo]y)e(?=d$)/,
    // some-thing, love-ly, hope-less, move-ment
    /(?<=[aeiouy][^aeiouy]{1,2})e(?=(l[ey]|less|ness|ful|fully|times?|things?|bod(y|ies)|ones?|where|what|how|day|sel(f|ves)|ways?|sides?|lines?|land|work|town|boys?|m[ea]n|ments?|some|hold|holds|ball|fore|book|style)$)/,
    // tongue, u-nique, ev-ery, mu-si-cal-ly
    /(?<=[gq]u)e(?=[sd]?$)/,
    /(?<=^ev)e(?=ry)/,
    /(?<=ic)a(?=lly$)/,
];

/** The [start, end) of each vowel that is sung in a lower-case word. */
const vowels = (word: string): Array<[number, number]> => {
    const silent = new Set(SILENT.map((pattern) => word.search(pattern)));
    const breaks = new Set(HIATUS.flatMap((pattern) => [...word.matchAll(pattern)].map((match) => match.index)));
    const isVowel = (i: number) => {
        // "u" belongs to its "q", and to the "g" of "tongue"; "y" starts a syllable in "yes" and "be-yond".
        if (word[i] === "u") return !(word[i - 1] === "q" || (word[i - 1] === "g" && silent.has(i + 1)));
        if (word[i] === "y") return !(/[aeiou]/.test(word[i + 1] ?? "") && (i === 0 || /[aeiou]/.test(word[i - 1])));
        return /[aeiou]/.test(word[i] ?? "") && !silent.has(i);
    };
    const found: Array<[number, number]> = [];
    for (let i = 0; i < word.length; i++) {
        if (!isVowel(i)) continue;
        const start = i;
        while (isVowel(i + 1) && !breaks.has(i + 1)) i++;
        found.push([start, i + 1]);
    }
    return found;
};

/** Where the consonants between two sung vowels are split: as many as can start a syllable go with the second. */
const cutBetween = (word: string, from: number, to: number): number => {
    const between = word.slice(from, to);
    // A silent vowel among them ends the first syllable ("some-thing", and "rac-ing" has none).
    const silent = between.search(/[aeiou](?=[^aeiou]*$)/);
    if (silent >= 0 && !/qu$/.test(between)) return from + silent + 1;
    const next = word.slice(to);
    if (between === "y" || between === "w") return /^(ing|ers?$|al)/.test(next) ? to : from;
    if (between === "x" || between === "ck" || (between === "ng" && /^(ing|ers?$)/.test(next))) return to;
    // lit-tle, cen-tre
    if (/[^aeiou][lr]$/.test(between) && /^e(s|d|$)/.test(next)) return to - 2;
    const onset = [3, 2].find((length) => between.length >= length && ONSETS.has(between.slice(-length)));
    return to - (onset ?? Math.min(between.length, 1));
};

/** A word's syllables, joined giving the word back; one for a word with a letter outside a to z. */
export const englishSyllables = (word: string): string[] => {
    const [, before, letters, after] = /^([^a-z]*)(.*?)([^a-z]*)$/i.exec(word)!;
    const lower = letters.toLowerCase();
    if (!/^[a-z][a-z']*$/.test(lower)) return [word];
    const base = lower.replace(/'s$/, "");
    const known = KNOWN.get(base);
    const cuts: number[] = [];
    if (known) {
        for (const part of known.slice(0, -1)) cuts.push((cuts[cuts.length - 1] ?? 0) + part.length);
    } else {
        const sung = vowels(base);
        for (let i = 1; i < sung.length; i++) cuts.push(cutBetween(base, sung[i - 1][1], sung[i][0]));
        // did-n't, could-n't, but don't
        const contraction = /[sd]n't$/.exec(lower);
        if (contraction) cuts.push(contraction.index + 1);
    }
    const parts = [0, ...cuts].map((cut, i) => letters.slice(cut, cuts[i]));
    parts[0] = before + parts[0];
    parts[parts.length - 1] += after;
    return parts;
};
