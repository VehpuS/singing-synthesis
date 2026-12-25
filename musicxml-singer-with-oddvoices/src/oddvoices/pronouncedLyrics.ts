// Lyrics for an oddvoices voice with every non-English syllable written as its pronunciation
// (openspec/changes/oddvoices-other-scripts, design Decisions 3 and 4). The syllables and their languages come from the
// part's uscore, which already follows the score's language, the part's own, the user's choice for single words and
// edited lyrics; eSpeak gives each one's pronunciation, mapped onto oddvoices' phonemes (`ipaToXsampa.ts`), and oddvoices
// sings it from X-SAMPA between slashes.

import { EventType, type OddVoiceJSON } from "../oddVoiceJSON/oddVoiceHelpers";
import { modifyLyricsForOddvoices, numberWord } from "../oddVoiceJSON/lyricsHelpers";
import { NO_LYRICS_SYLLABLE } from "../oddVoiceJSON";
import { isEnglish, syllablesOfUscore } from "../sinsyInput";
import { xsampaSyllable } from "./ipaToXsampa";
import type { SynthesisInput } from "./synthesisClient";

/** eSpeak's pronunciation of each syllable in a language (`SinsyEngineClient.phonemes`). */
export type PhonemeSource = (voice: string, syllables: readonly string[]) => Promise<string[]>;

/**
 * Pronunciations fetched or being fetched this session, by language and syllable, so parts sung at once share one
 * request. A failed request is forgotten, so the next sing asks again.
 */
export type PhonemeCache = Map<string, Promise<string>>;

const cacheKey = (language: string, syllable: string) => `${language}\u0000${syllable}`;

/** Whether a part has any syllable oddvoices should sing with eSpeak's pronunciation. */
export const needsPronunciation = (uscore: string): boolean =>
    syllablesOfUscore(uscore).some(({ language }) => !isEnglish(language));

/**
 * What an oddvoices part's words depend on in its uscore: its syllables and their languages when any isn't English, or
 * "" when all are (oddvoices then sings its own lyrics). Two uscores with the same key sing the same on oddvoices.
 */
export const pronunciationKey = (uscore: string): string => {
    const syllables = syllablesOfUscore(uscore);
    if (!syllables.some(({ language }) => !isEnglish(language))) return "";
    return syllables.map(({ syllable, language }) => `${language}:${syllable}`).join(" ");
};

/** A syllable as oddvoices reads it today: its letters a to z, a small number's word, or "ah" when it has neither. */
const asWritten = (syllable: string) =>
    modifyLyricsForOddvoices(syllable).trim() || (numberWord(syllable) ?? NO_LYRICS_SYLLABLE);

/**
 * The part's oddvoices input with its lyrics rebuilt from its uscore: English syllables as written, others as their
 * pronunciation (`/.../`), or as written when eSpeak's answer can't be sung on one note. The input comes back as it is
 * when every syllable is English, and when the uscore's syllables don't line up one to one with the notes oddvoices
 * starts (they always should; a mismatch would put words on the wrong notes). Rejects when the pronunciations can't
 * be fetched.
 */
export const withPronouncedLyrics = async (
    { oddVoiceJson, uscore }: SynthesisInput,
    phonemes: PhonemeSource,
    cache: PhonemeCache = new Map()
): Promise<OddVoiceJSON> => {
    const syllables = syllablesOfUscore(uscore);
    if (!syllables.some(({ language }) => !isEnglish(language))) return oddVoiceJson;
    const notesStarted = oddVoiceJson.events.filter((event) => event.type === EventType.NoteOn).length;
    if (notesStarted !== syllables.length) {
        console.info(
            `oddvoices lyrics: ${syllables.length} syllables for ${notesStarted} notes, so the words are sung as written`
        );
        return oddVoiceJson;
    }
    // Ask for what the cache doesn't have, one request per language.
    const missing = new Map<string, Set<string>>();
    for (const { syllable, language } of syllables) {
        if (isEnglish(language) || cache.has(cacheKey(language, syllable))) continue;
        if (!missing.has(language)) missing.set(language, new Set());
        missing.get(language)!.add(syllable);
    }
    for (const [language, wanted] of missing) {
        const list = [...wanted];
        const request = phonemes(language, list);
        list.forEach((syllable, i) => {
            const key = cacheKey(language, syllable);
            const answer = request.then((answers) => answers[i] ?? "");
            cache.set(key, answer);
            answer.catch(() => {
                if (cache.get(key) === answer) cache.delete(key);
            });
        });
    }
    const answers = await Promise.all(
        syllables.map(({ syllable, language }) =>
            isEnglish(language) ? undefined : cache.get(cacheKey(language, syllable))
        )
    );
    const words = syllables.map(({ syllable, language }, i) => {
        if (isEnglish(language)) return asWritten(syllable);
        const { phonemes: sounds, unmapped } = xsampaSyllable(answers[i] ?? "");
        if (unmapped.length > 0) console.info(`oddvoices lyrics: no oddvoices sound for ${unmapped.join(" ")} in “${syllable}”`);
        return sounds ? `/${sounds.join("")}/` : asWritten(syllable);
    });
    return { ...oddVoiceJson, lyrics: words.join(" ") };
};
