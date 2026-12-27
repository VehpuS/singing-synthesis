// The entry point that the MuseScore library's singer (musescore-voices/src/singer.cpp) runs in QuickJS. It is given
// `engines` by the C++ side and gives it back `plan`, both as text.

import { type Phrase, planPhrase } from "./plan";

interface NativeEngines {
    /** oddvoices' phonemes for a word, separated by spaces. */
    pronounce: (word: string) => string;
    isWord: (word: string) => boolean;
    /** eSpeak's phonemes for a syllable in a language (`sinsy_phonemes`). */
    phonemes: (language: string, syllable: string) => string;
}

const root = globalThis as unknown as { engines: NativeEngines; plan: (phrase: string) => Promise<string> };

root.plan = async (phrase) => {
    const { pronounce, isWord, phonemes } = root.engines;
    const plan = await planPhrase(JSON.parse(phrase) as Phrase, {
        pronounce: (word) => pronounce(word).split(" "),
        isWord,
        phonemes: async (language, syllables) => syllables.map((syllable) => phonemes(language, syllable)),
    });
    return JSON.stringify(plan);
};
