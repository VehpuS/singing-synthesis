// What get_lyrics returns and how edit_lyrics changes a part (openspec/changes/agent-access, task A.4): the same lyrics
// and restore as the part's "Edit lyrics" dialog, and the same words and languages as "Lyrics languages", so an agent's
// edit is one a person could make.

import {
    type ScorePart,
    hasEditedLyrics,
    partRef,
    shownLyrics,
    withEditedLyrics,
    wordsFollowLanguage,
    wordsOfPart,
} from "../components/App/readScore";
import { syllableHint } from "../components/Part/syllableHint";
import type { LyricsLanguages, ScoreShape } from "../lyricsLanguages";
import { Voice } from "../oddvoices/oddvoicesUtils";
import { lyricsToSyllables } from "../sinsyInput";
import { wantedLanguage, withLanguage } from "./languages";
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

/** A part's lyrics as its "Edit lyrics" dialog shows them, with the hint the dialog gives when the count is off. */
export const partLyrics = (part: ScorePart, name: string, voice: Voice, status: ToolPartStatus): PartLyrics => {
    // As the dialog: the syllables as written, where the language matters to the voice.
    const followsLanguage = wordsFollowLanguage(part, voice);
    const { lyrics } = shownLyrics(part, followsLanguage);
    const edited = hasEditedLyrics(part);
    if (!followsLanguage) return { part: name, voice, lyrics, edited, status };
    const words = wordsOfPart(part).map((word, i) => ({
        word: i + 1,
        text: word.text,
        ...(word.language ? { language: word.language } : {}),
        ...(word.change ? { chosen: true as const } : {}),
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
 * What an agent's edit comes to, checked as the page checks it: the part's lyrics and the score's languages after it, or
 * undefined where the edit changes nothing. Word numbers count the words of the lyrics after the edit, as get_lyrics
 * would list them.
 */
export const editedLyrics = (
    part: ScorePart,
    name: string,
    voice: Voice,
    edit: LyricsEdit,
    shape: ScoreShape
): { lyrics: string; languages: LyricsLanguages } | undefined => {
    const { lyrics, restore, word_languages } = edit;
    if (lyrics === undefined && !restore && word_languages === undefined) {
        throw new Error("Pass lyrics, restore or word_languages.");
    }
    if (lyrics !== undefined && restore) throw new Error("Pass lyrics or restore, not both.");
    if (lyrics !== undefined && (typeof lyrics !== "string" || !lyrics.trim())) {
        throw new Error("The lyrics are empty. To put back the score's lyrics, pass restore: true.");
    }
    const shown = shownLyrics(part, wordsFollowLanguage(part, voice));
    const target = restore ? (shown.scoreLyrics ?? part.generatedLyrics) : (lyrics ?? shown.lyrics);
    let { languages } = part;
    if (word_languages !== undefined) {
        if (!Array.isArray(word_languages)) throw new Error("word_languages is a list of { word, language }.");
        const words = wordsOfPart(target === shown.lyrics ? part : withEditedLyrics(part, target));
        for (const { word, language } of word_languages) {
            const found = Number.isInteger(word) ? words[word - 1] : undefined;
            if (!found) {
                throw new Error(
                    `There is no word ${word}. ${name} sings ${words.length} word${words.length === 1 ? "" : "s"}, ` +
                        "numbered from 1 as get_lyrics lists them."
                );
            }
            const place = { kind: "words" as const, from: found.from, to: found.to };
            const verse = shape.verses.length > 1 ? { verse: found.verse } : {};
            languages = withLanguage(
                languages,
                { place, parts: [partRef(part.splitParams)], ...verse },
                wantedLanguage(language),
                shape
            );
        }
    }
    if (target === shown.lyrics && JSON.stringify(languages) === JSON.stringify(part.languages)) return undefined;
    return { lyrics: target, languages };
};
