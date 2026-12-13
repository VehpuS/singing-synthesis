/** Languages the user chose for single syllables, by the syllable's place among the notes that start one. */
export type WordLanguages = Readonly<Record<number, string>>;

/** Whether two sets of word languages hold the same choices. */
export const sameWordLanguages = (a: WordLanguages = {}, b: WordLanguages = {}) =>
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([index, language]) => b[Number(index)] === language);
