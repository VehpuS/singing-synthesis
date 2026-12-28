// What the engines sing for a phrase that MuseScore plays (openspec/changes/musescore-voices). It comes as notes in
// seconds and syllables, already in playing order (playedScore.ts), so this turns them into the note events the app
// makes from a score, and from there on the words are prepared exactly as in the app: numbers, split words, other
// languages. It is bundled into one file that the plugin's singer runs in QuickJS (musescore-voices/).

import type { MusicXmlNoteEvent } from "../musicXmlParsing/types";
import { generateOddVoiceJsonForSplit, type SplitParams } from "../oddVoiceJSON";
import { lyricNotesOf } from "../oddVoiceJSON/lyricNotes";
import { LYRICS_TO_CONSIDER_AS_CONTINUATIONS } from "../oddVoiceJSON/lyricsHelpers";
import { fitSyllables, type EngineReadings } from "../oddvoices/fitSyllables";
import { type PhonemeSource, withPronouncedLyrics } from "../oddvoices/pronouncedLyrics";
import { generateUscoreForSplit } from "../sinsyInput";

/** A note as MuseScore plays it, tied notes joined. */
export interface PlayedNote {
    /** Seconds from the start of the phrase. */
    time: number;
    seconds: number;
    /** MIDI pitch, with cents as a fraction. */
    pitch: number;
    staccato?: boolean;
    /** The syllable written on the note. Without one, the note holds the syllable before it. */
    syllable?: string;
    /** Whether the syllable goes on with the word of the one before. */
    continuesWord?: boolean;
    /** The language the syllable is sung in, which the whole score has decided (playedScore.ts). */
    language?: string;
}

export interface Phrase {
    voice: "air" | "cicada" | "quake" | "sinsy";
    /** One voice's notes in order, none overlapping the next. */
    notes: PlayedNote[];
}

/** What one engine sings: oddvoices' JSON or Sinsy's score text. */
export type Plan = { engine: "oddvoices"; voice: string; json: string } | { engine: "sinsy"; uscore: string };

export interface Engines extends EngineReadings {
    /** eSpeak's pronunciation of each syllable in a language. */
    phonemes: PhonemeSource;
}

const SPLIT: SplitParams = { partIdx: 0, partName: "", voice: 1, chordLevel: 1, largestChordLvl: 1, numVoices: 1 };
/** Shorter gaps than this are how MuseScore rounds its times, not rests. */
const SMALLEST_REST_SECONDS = 0.005;

const isSung = (syllable: string | undefined): syllable is string =>
    syllable !== undefined && !LYRICS_TO_CONSIDER_AS_CONTINUATIONS.includes(syllable.trim());

/** The phrase as the app's note events, with a rest in each gap. */
export const noteEventsOf = (notes: readonly PlayedNote[]): MusicXmlNoteEvent[] => {
    const at = { partIdx: SPLIT.partIdx, partName: SPLIT.partName, measureIdx: 0, voice: 1, chordLevel: 1 };
    const events: MusicXmlNoteEvent[] = [];
    let end = 0;
    notes.forEach((note, i) => {
        if (note.time - end > SMALLEST_REST_SECONDS) {
            events.push({ ...at, time: end, eventSeconds: note.time - end, isRest: true });
        }
        const next = notes[i + 1]?.time ?? Infinity;
        const isJoined = next - (note.time + note.seconds) <= SMALLEST_REST_SECONDS;
        end = isJoined ? next : note.time + note.seconds;
        const sung = isSung(note.syllable);
        events.push({
            ...at,
            time: note.time,
            eventSeconds: end - note.time,
            frequency: 440 * 2 ** ((note.pitch - 69) / 12),
            isRest: false,
            lyricsChanged: sung,
            lyrics: sung ? ` ${note.syllable!.trim()}` : "",
            ...(sung && note.continuesWord ? { continuesWord: true } : {}),
            isStaccato: Boolean(note.staccato),
        });
    });
    return events;
};

/** What the phrase's voice sings. Rejects when a pronunciation can't be had. */
export const planPhrase = async ({ voice, notes }: Phrase, engines: Engines): Promise<Plan> => {
    const noteEvents = noteEventsOf(notes);
    const languages = notes.filter(({ syllable }) => isSung(syllable)).map(({ language }) => language);
    const uscore = generateUscoreForSplit({
        splitParams: SPLIT,
        noteEvents,
        language: languages[0],
        wordLanguages: Object.fromEntries(languages.flatMap((language, i) => (language ? [[i, language]] : []))),
    });
    if (voice === "sinsy") return { engine: "sinsy", uscore };
    const oddVoiceJson = generateOddVoiceJsonForSplit({ splitParams: SPLIT, noteEvents });
    const pronounced = await withPronouncedLyrics({ oddVoiceJson, uscore }, engines.phonemes);
    const fitted = fitSyllables(pronounced, lyricNotesOf(noteEvents), engines);
    return { engine: "oddvoices", voice, json: JSON.stringify(fitted) };
};
