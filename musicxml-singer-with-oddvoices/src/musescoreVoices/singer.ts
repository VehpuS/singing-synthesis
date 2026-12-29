// The entry point that the MuseScore plugin's singer (musescore-voices/src/singer.cpp) runs in QuickJS. It is given
// `engines` by the C++ side and gives it back `plan` and `readScore`, all as text.

import { readLiveScore } from "./liveScore";
import { type Phrase, planPhrase } from "./plan";
import { asText, singScore } from "./playedScore";
import { readSavedScore } from "./savedScore";
import { provideDom } from "./xmlDocument";

interface NativeEngines {
    /** oddvoices' phonemes for a word, separated by spaces. */
    pronounce: (word: string) => string;
    isWord: (word: string) => boolean;
    /** eSpeak's phonemes for a syllable in a language (`sinsy_phonemes`). */
    phonemes: (language: string, syllable: string) => string;
}

const root = globalThis as unknown as {
    engines: NativeEngines;
    plan: (phrase: string) => Promise<string>;
    /** What a score's parts sing: the add-on's JSON, or a saved score's .mscx. */
    readScore: (text: string) => string;
};

provideDom();

root.plan = async (phrase) => {
    const { pronounce, isWord, phonemes } = root.engines;
    const plan = await planPhrase(JSON.parse(phrase) as Phrase, {
        pronounce: (word) => pronounce(word).split(" "),
        isWord,
        phonemes: async (language, syllables) => syllables.map((syllable) => phonemes(language, syllable)),
    });
    return JSON.stringify(plan);
};

root.readScore = (text) => {
    const score = text.startsWith("{") ? readLiveScore(text) : readSavedScore(text);
    return asText(score.name, singScore(score));
};
