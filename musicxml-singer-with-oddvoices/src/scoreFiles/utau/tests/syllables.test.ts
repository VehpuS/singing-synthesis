import { describe, expect, it } from "vitest";
import { englishSyllables } from "../syllables";

const COMMON = `the and you love heart night time home gone make smile strange queue eyes breathe through thought
walked loved called kissed changed
wan-ted nee-ded hea-ven ne-ver e-ver ri-ver o-ver o-pen wa-ter la-ter pa-per ba-by
la-dy cra-zy ho-ney mo-ney sto-ry ma-ny ve-ry o-nly a-way a-lone a-gain a-bout a-round
to-day to-night to-geth-er for-ev-er re-mem-ber sum-mer win-ter hap-py lit-tle mid-dle ta-ble
peo-ple sin-gle an-gel dan-ger strug-gle twin-kle won-der num-ber chil-dren hun-dred
fa-ther mo-ther no-thing some-thing ev-ery-thing sun-shine rain-bow moon-light
beau-ti-ful to-mor-row yes-ter-day me-mo-ry u-ni-verse i-ma-gine
ra-di-o vi-de-o cre-ate qui-et li-on po-em be-ing go-ing cry-ing
did-n't could-n't don't can't won't i'm you're they've
sta-tion spe-cial na-ture mu-sic hal-le-lu-jah`
    .trim()
    .split(/\s+/);

describe("English words split into syllables", () => {
    it.each(COMMON)("%s", (split) => {
        const parts = split.split("-");
        const got = englishSyllables(parts.join(""));
        // How many there are decides which notes they are sung on; where a word is cut matters much less.
        expect(got.length, got.join("-")).toBe(parts.length);
        expect(got.join("")).toBe(parts.join(""));
    });

    it("cuts between syllables, before the consonants that start one", () => {
        const cuts = "summer little middle children twinkle hundred angel didn't Wednesday";
        expect(cuts.split(" ").map((word) => englishSyllables(word).join("-"))).toEqual(
            "sum-mer lit-tle mid-dle chil-dren twin-kle hun-dred an-gel did-n't Wednes-day".split(" ")
        );
    });

    it("keeps capitals and punctuation", () => {
        expect(englishSyllables('"Summer,')).toEqual(['"Sum', "mer,"]);
        expect(englishSyllables("HAPPY!")).toEqual(["HAP", "PY!"]);
    });

    it("leaves what is not an English word whole", () => {
        for (const word of ["", "!", "12", "café", "愛してる", "Привет"])
            expect(englishSyllables(word)).toEqual([word]);
    });
});
