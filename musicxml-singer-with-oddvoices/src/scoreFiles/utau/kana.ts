// Japanese written in Latin letters, as UTAU songs often have it, turned into the kana the engines read (Decision 5,
// step 3): eSpeak reads "shi" as English letters and し as Japanese.

const ROWS: Record<string, string> = {
    "": "あ い う え お",
    k: "か き く け こ",
    g: "が ぎ ぐ げ ご",
    s: "さ すぃ す せ そ",
    z: "ざ ずぃ ず ぜ ぞ",
    t: "た てぃ とぅ て と",
    d: "だ でぃ どぅ で ど",
    n: "な に ぬ ね の",
    h: "は ひ ふ へ ほ",
    b: "ば び ぶ べ ぼ",
    p: "ぱ ぴ ぷ ぺ ぽ",
    m: "ま み む め も",
    r: "ら り る れ ろ",
    f: "ふぁ ふぃ ふ ふぇ ふぉ",
    v: "ゔぁ ゔぃ ゔ ゔぇ ゔぉ",
    w: "わ うぃ う うぇ を",
    ts: "つぁ つぃ つ つぇ つぉ",
    sh: "しゃ し しゅ しぇ しょ",
    ch: "ちゃ ち ちゅ ちぇ ちょ",
    j: "じゃ じ じゅ じぇ じょ",
    y: "や い ゆ いぇ よ",
    ky: "きゃ きぃ きゅ きぇ きょ",
    gy: "ぎゃ ぎぃ ぎゅ ぎぇ ぎょ",
    ny: "にゃ にぃ にゅ にぇ にょ",
    hy: "ひゃ ひぃ ひゅ ひぇ ひょ",
    by: "びゃ びぃ びゅ びぇ びょ",
    py: "ぴゃ ぴぃ ぴゅ ぴぇ ぴょ",
    my: "みゃ みぃ みゅ みぇ みょ",
    ry: "りゃ りぃ りゅ りぇ りょ",
};

const KANA = new Map(
    Object.entries(ROWS).flatMap(([consonant, row]) =>
        row.split(" ").map((kana, i) => [consonant + "aiueo"[i], kana] as const)
    )
);
// Other spellings of the same syllables.
for (const [latin, kana] of Object.entries({ si: "し", ti: "ち", tu: "つ", hu: "ふ", zi: "じ", n: "ん", nn: "ん" })) {
    KANA.set(latin, kana);
}

/** The kana for one Japanese syllable in Latin letters, or undefined for anything else. */
export const kanaFor = (latin: string): string | undefined => KANA.get(latin.toLowerCase());

/** Whether a lyric is written in kana only. */
export const isKana = (lyric: string): boolean => /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(lyric);
