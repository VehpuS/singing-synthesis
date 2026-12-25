import { expect, it } from "vitest";
import { isKana, kanaFor } from "../kana";

it("turns Japanese syllables in Latin letters into kana", () => {
    const read = (latin: string) => latin.split(" ").map(kanaFor).join(" ");
    expect(read("a i u e o")).toBe("あ い う え お");
    expect(read("ka shi tsu te no")).toBe("か し つ て の");
    expect(read("si ti tu hu zi")).toBe("し ち つ ふ じ");
    expect(read("ha ma ya ra wa wo n")).toBe("は ま や ら わ を ん");
    expect(read("ga za ji da ba pa fu")).toBe("が ざ じ だ ば ぱ ふ");
    expect(read("kya sho chu ja nyu hyo ryo fa ti tsa")).toBe("きゃ しょ ちゅ じゃ にゅ ひょ りょ ふぁ ち つぁ");
    expect(read("KA Shi")).toBe("か し");
});

it("has a different kana for every syllable of its rows", () => {
    const consonants = " k g s z t d n h b p m r f v w ts sh ch j y ky gy ny hy by py my ry".split(" ");
    const all = consonants.flatMap((consonant) => ["a", "u", "e", "o"].map((vowel) => kanaFor(consonant + vowel)));
    expect(all.every((kana) => kana && isKana(kana))).toBe(true);
    // Three are written two ways: "fu" and "hu", "tu" and "tsu", "u" and "wu".
    expect(new Set(all).size).toBe(all.length - 3);
});

it("leaves other words alone", () => {
    for (const word of ["love", "the", "k", "", "か", "a k"]) expect(kanaFor(word)).toBeUndefined();
    expect(["かな", "カー", "愛", "ka", ""].map(isKana)).toEqual([true, true, false, false, false]);
});
