// What get_lyrics returns and how edit_lyrics changes a part (openspec/changes/agent-access, task A.4): the same
// lyrics, word languages and restore as the part's "Edit lyrics" dialog, so an agent's edit is one a person could make.

import {
    type ScorePart,
    lyricsWords,
    shownLyrics,
    withEditedLyrics,
    wordsFollowLanguage,
} from "../components/App/readScore";
import { syllableHint } from "../components/Part/syllableHint";
import { type WordLanguages, sameWordLanguages } from "../components/Part/wordLanguages";
import { Voice } from "../oddvoices/oddvoicesUtils";
import { lyricsToSyllables } from "../sinsyInput";
import { resolveLanguage } from "./resolve";
import type { ToolPartStatus } from "./scoreSummary";

export interface PartLyrics {
    part: string;
    voice: Voice;
    lyrics: string;
    edited: boolean;
    syllables_sung?: number;
    words?: Array<{ word: number; text: string; language?: string; chosen?: true }>;
    status: ToolPartStatus;
    note?: string;
}

export interface LyricsEdit {
    lyrics?: string;
    restore?: boolean;
    word_languages?: Array<{ word: number; language: string }>;
}

const isEdited = (part: ScorePart) =>
    part.output.lyrics !== part.generatedLyrics || Object.keys(part.wordLanguageOverrides ?? {}).length > 0;

/** A part's lyrics as its "Edit lyrics" dialog shows them, with the hint the dialog gives when the count is off. */
export const partLyrics = (part: ScorePart, name: string, voice: Voice, status: ToolPartStatus): PartLyrics => {
    // As the dialog: the syllables as written, each word with its language, where the language matters to the voice.
    const followsLanguage = wordsFollowLanguage(part, voice);
    const { lyrics } = shownLyrics(part, followsLanguage);
    const edited = isEdited(part);
    if (!followsLanguage) return { part: name, voice, lyrics, edited, status };
    const words = lyricsWords(part, lyrics, part.wordLanguageOverrides ?? {}).map((word, i) => ({
        word: i + 1,
        text: word.text,
        ...(word.language ? { language: word.language } : {}),
        ...(word.chosen ? { chosen: true as const } : {}),
    }));
    const offCount = edited && lyricsToSyllables(lyrics).length !== part.sinsySyllableCount;
    return {
        part: name,
        voice,
        lyrics,
        edited,
        syllables_sung: part.sinsySyllableCount,
        words,
        status,
        ...(offCount ? { note: syllableHint(lyrics, part.sinsySyllableCount) } : {}),
    };
};

/**
 * The part after an agent's edit, checked as the dialog checks it, or undefined when the edit changes nothing.
 * Word numbers count the words of the lyrics after the edit, as get_lyrics would list them.
 */
export const editedPart = (part: ScorePart, name: string, voice: Voice, edit: LyricsEdit): ScorePart | undefined => {
    const { lyrics, restore, word_languages } = edit;
    if (lyrics === undefined && !restore && word_languages === undefined) {
        throw new Error("Pass lyrics, restore or word_languages.");
    }
    if (lyrics !== undefined && restore) throw new Error("Pass lyrics or restore, not both.");
    if (lyrics !== undefined && (typeof lyrics !== "string" || !lyrics.trim())) {
        throw new Error("The lyrics are empty. To put back the score's lyrics, pass restore: true.");
    }
    // Word languages count for every voice: Sinsy sings each word in its language, oddvoices pronounces it in it.
    const shown = shownLyrics(part, wordsFollowLanguage(part, voice) || word_languages !== undefined);
    const target = restore ? (shown.scoreLyrics ?? part.generatedLyrics) : (lyrics ?? shown.lyrics);
    const choices: Record<number, string> = restore ? {} : { ...part.wordLanguageOverrides };
    if (word_languages !== undefined) {
        if (!Array.isArray(word_languages)) throw new Error("word_languages is a list of { word, language }.");
        const words = lyricsWords(part, target, choices);
        for (const { word, language } of word_languages) {
            const found = Number.isInteger(word) ? words[word - 1] : undefined;
            if (!found) {
                throw new Error(
                    `There is no word ${word}. ${name} sings ${words.length} word${words.length === 1 ? "" : "s"}, ` +
                        "numbered from 1 as get_lyrics lists them."
                );
            }
            const automatic =
                String(language ?? "")
                    .trim()
                    .toLowerCase() === "auto";
            const code = automatic ? undefined : resolveLanguage(language);
            for (const index of found.syllables) {
                if (code === undefined) delete choices[index];
                else choices[index] = code;
            }
        }
    }
    const unchanged = target === shown.lyrics && sameWordLanguages(choices, part.wordLanguageOverrides);
    if (unchanged) return undefined;
    return withEditedLyrics(part, target, choices as WordLanguages);
};
