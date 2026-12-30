// The "Lyrics languages" panel in MuseScore, without its window (openspec/changes/align-lyrics-languages, design
// Decision 3): what is selected in the score, whom a language is for, and the list of changes. The add-on
// (musescore-voices/addon/score-singer/languages.qml) reads the score, draws this, and keeps what it gives to save. Its
// rules and words are the app's own.

import {
    chosenMessage,
    offeredLanguages,
    partsLabel,
    placeLabel,
    type ScoreNames,
} from "../components/LyricsLanguages/wording";
import { filterLanguages, languageName } from "../components/LanguageDialog/languageNames";
import {
    choicesInside,
    choose,
    clearChoices,
    comparePositions,
    isForPart,
    type LanguageChange,
    languagesOf,
    type LyricsLanguages,
    type PlacedSyllable,
    type Place,
    type ScorePosition,
    type ScoreShape,
    type Target,
} from "../lyricsLanguages";
import { readSavedLanguages, savedLanguages } from "../lyricsLanguages/saved";
import { guessLyricsLanguage, scriptOf } from "../sinsyInput/lyricsLanguage";

const TICKS = 480;

/** The open score as the add-on reads it. Ticks are from the score's start, 480 to a quarter note. */
export interface PanelScore {
    bars: Array<{ number: string; start: number }>;
    /** Where the last bar ends. */
    end: number;
    /** The parts that can sing, with their places among all the score's parts. */
    parts: Array<{ index: number; name: string }>;
    /** The syllables of each voice of each staff, in its order. */
    lines: Array<{ part: number; syllables: Array<[tick: number, verse: number, isHyphened: 0 | 1, text: string]> }>;
}

/** What is selected: all of some staves from one tick up to another, or single words and notes. */
export type PanelSelection =
    | { kind: "range"; from: number; to: number; parts: number[] }
    | { kind: "items"; items: Array<{ part: number; tick: number; verse?: number }> };

interface Word {
    part: number;
    verse: number;
    text: string;
    from: ScorePosition;
    language: string;
}

interface Selected {
    place: Place;
    /** The parts it is selected in, by their places among all the score's parts. */
    parts: number[];
    /** For words, the verse they are in. */
    verse?: number;
}

export interface Choice {
    value: string;
    label: string;
}

/** What the panel shows. */
export interface PanelView {
    song: string;
    isGuessed: boolean;
    /** Absent while nothing is selected that has a language. */
    selected?: {
        title: string;
        parts: Choice[];
        partsValue: string;
        verses: Choice[];
        versesValue: string;
        languages: Array<{ language: string; name: string }>;
        canClear: boolean;
    };
    changes: Array<{ language: string; where: string }>;
    message: string;
    /** Whether smaller choices inside the last one can take on its language too. */
    canChangeInside: boolean;
    canUndo: boolean;
}

const EMPTY: PanelScore = { bars: [], end: 0, parts: [], lines: [] };

export class LanguagesPanel {
    private score = EMPTY;
    private saved = "";
    private languages: LyricsLanguages = { song: { language: "en", guessed: true }, changes: [] };
    private guess = "en";
    private words: Word[] = [];
    private selected?: Selected;
    private forParts: "these" | "all" = "all";
    private forVerses: "one" | "every" = "every";
    private message = "";
    private inside?: { target: Target; language: string };
    /** What the score kept before each choice made here, for Undo. */
    private past: string[] = [];

    /** The score as it is now, and what it keeps (lyricsLanguages/saved.ts). */
    read(score: PanelScore, saved: string): void {
        const isOther = saved !== this.saved;
        this.score = score;
        const text = score.lines.map(({ syllables }) => wordsIn(syllables)).join(" ");
        this.guess = guessLyricsLanguage("", text);
        this.take(saved);
        // Changed elsewhere, such as in another panel: going back would lose that.
        if (isOther) this.past = [];
    }

    private take(saved: string): void {
        this.saved = saved;
        this.languages = readSavedLanguages(saved, this.names(), this.guess) ?? {
            song: { language: this.guess, guessed: true },
            changes: [],
        };
        this.words = this.readWords();
    }

    /** The parts' names by their places among all the score's parts. */
    private names(): string[] {
        const names: string[] = [];
        for (const { index, name } of this.score.parts) names[index] = name;
        return names;
    }

    private readWords(): Word[] {
        const script = scriptOf(this.score.lines.map(({ syllables }) => wordsIn(syllables)).join(" "));
        return this.score.lines.flatMap(({ part, syllables }) => {
            const verses = [...new Set(syllables.map(([, verse]) => verse))];
            return verses.flatMap((verse) => {
                let isHyphened = false;
                const placed = syllables
                    .filter((syllable) => syllable[1] === verse)
                    .map(([tick, , hyphen, text]): PlacedSyllable => {
                        const continuesWord = isHyphened;
                        isHyphened = hyphen === 1;
                        return { ...this.positionOf(tick), text, verse, continuesWord };
                    });
                const chosen = languagesOf(placed, { part }, this.languages, { script });
                const words: Word[] = [];
                placed.forEach(({ bar, at, text, continuesWord }, i) => {
                    if (continuesWord && words.length) words[words.length - 1].text += `-${text}`;
                    else words.push({ part, verse, text, from: { bar, at }, language: chosen[i].language });
                });
                return words;
            });
        });
    }

    private positionOf(tick: number): ScorePosition {
        const { bars } = this.score;
        let bar = bars.length - 1;
        while (bar > 0 && bars[bar].start > tick) bar--;
        return { bar, at: (tick - (bars[bar]?.start ?? 0)) / TICKS };
    }

    /** Takes over what is selected in the score, whose parts are by their places among all the score's parts. */
    select(selection: PanelSelection | null): void {
        const next = selection ? this.selectedIn(selection) : undefined;
        if (JSON.stringify(next) === JSON.stringify(this.selected)) return;
        if (next) {
            this.forParts = "these";
            this.forVerses = next.place.kind === "words" ? "one" : "every";
            this.say("");
        }
        this.selected = next;
    }

    private selectedIn(selection: PanelSelection): Selected | undefined {
        const { bars } = this.score;
        const singing = this.score.parts.map(({ index }) => index);
        const inOrder = (parts: number[]) => singing.filter((index) => parts.indexOf(index) >= 0);
        if (selection.kind === "range") {
            const parts = inOrder(selection.parts);
            if (!parts.length || !bars.length) return undefined;
            const [from, end] = [this.positionOf(selection.from), this.positionOf(selection.to)];
            const isToTheEnd = selection.to >= this.score.end;
            if (from.at === 0 && (end.at === 0 || isToTheEnd)) {
                const to = isToTheEnd ? bars.length - 1 : end.bar - 1;
                const isAll = from.bar === 0 && to === bars.length - 1;
                return { place: isAll ? { kind: "part" } : { kind: "bars", from: from.bar, to }, parts };
            }
            return this.wordsAsSelected(
                this.words.filter(
                    (word) =>
                        parts.indexOf(word.part) >= 0 &&
                        comparePositions(from, word.from) <= 0 &&
                        (isToTheEnd || comparePositions(word.from, end) < 0)
                )
            );
        }
        return this.wordsAsSelected(
            selection.items.flatMap(({ part, tick, verse }) => {
                const at = this.positionOf(tick);
                // The word that is sung there: the last one that starts by then.
                const before = this.words.filter(
                    (word) =>
                        word.part === part &&
                        (verse === undefined || word.verse === verse) &&
                        comparePositions(word.from, at) <= 0
                );
                return before.slice(-1);
            })
        );
    }

    private wordsAsSelected(words: Word[]): Selected | undefined {
        if (!words.length) return undefined;
        const verse = words[0].verse;
        const starts = words
            .filter((word) => word.verse === verse)
            .map(({ from }) => from)
            .sort(comparePositions);
        const parts = this.score.parts
            .map(({ index }) => index)
            .filter((index) => words.some(({ part }) => part === index));
        return { place: { kind: "words", from: starts[0], to: starts[starts.length - 1] }, parts, verse };
    }

    private wordsAt({ place, parts, verse }: Selected, part = parts[0]): Word[] {
        if (place.kind !== "words") return [];
        return this.words.filter(
            (word) =>
                word.part === part &&
                (verse === undefined || word.verse === verse) &&
                comparePositions(place.from, word.from) <= 0 &&
                comparePositions(word.from, place.to) <= 0
        );
    }

    /** The parts that have the selected words at the same place. */
    private partsWithSameWords(selected: Selected): number[] {
        const textOf = (part: number) =>
            this.wordsAt(selected, part)
                .map(({ text }) => text.toLowerCase())
                .join(" ");
        const wanted = textOf(selected.parts[0]);
        return this.score.parts.map(({ index }) => index).filter((index) => wanted && textOf(index) === wanted);
    }

    private shape(): ScoreShape {
        const verses = [...new Set(this.words.map(({ verse }) => verse))].sort((a, b) => a - b);
        return { parts: this.score.parts.map(({ index }) => ({ part: index })), verses };
    }

    private scoreNames(): ScoreNames {
        return {
            bars: this.score.bars.map(({ number }) => number),
            parts: this.score.parts.map(({ index, name }) => ({
                ref: { part: index },
                label: name || `Part ${index + 1}`,
            })),
        };
    }

    private target(selected: Selected): Target {
        const all = this.score.parts.length;
        const parts =
            this.forParts === "these"
                ? selected.parts
                : selected.place.kind === "words"
                  ? this.partsWithSameWords(selected)
                  : [];
        const { verse } = selected;
        return {
            place: selected.place,
            ...(parts.length && parts.length < all ? { parts: parts.map((part) => ({ part })) } : {}),
            ...(this.forVerses === "one" && verse !== undefined && this.shape().verses.length > 1 ? { verse } : {}),
        };
    }

    private title(selected: Selected): string {
        const { place, parts, verse } = this.target(selected);
        if (place.kind === "part" && !parts && verse === undefined) return "Whole song";
        const texts = this.wordsAt(selected).map(({ text }) => text);
        return placeLabel({ place }, this.scoreNames().bars, texts);
    }

    private changeLabel(change: LanguageChange): string {
        const names = this.scoreNames();
        const inPart = this.score.parts.find(
            ({ index }) =>
                isForPart(change.parts, { part: index }) &&
                this.wordsAt({ place: change.place, parts: [index], verse: change.verse }).length
        );
        const words = inPart ? this.wordsAt({ place: change.place, parts: [inPart.index], verse: change.verse }) : [];
        const texts = words.filter(({ verse }) => verse === words[0].verse).map(({ text }) => text);
        return placeLabel(change, names.bars, texts);
    }

    private cleared(selected: Selected): LyricsLanguages {
        const target = this.target(selected);
        const cleared = clearChoices(this.languages, target, this.shape());
        const isSong = target.place.kind === "part" && !target.parts && target.verse === undefined;
        return isSong ? { ...cleared, song: { language: this.guess, guessed: true } } : cleared;
    }

    view(): PanelView {
        const { selected, languages } = this;
        const names = this.scoreNames();
        const verses = this.shape().verses;
        return {
            song: languageName(languages.song.language),
            isGuessed: languages.song.guessed,
            ...(selected
                ? {
                      selected: {
                          title: this.title(selected),
                          parts: this.partChoices(selected, names),
                          partsValue: this.forParts,
                          verses:
                              selected.verse !== undefined && verses.length > 1
                                  ? [
                                        { value: "one", label: `Verse ${selected.verse} only` },
                                        { value: "every", label: verses.length === 2 ? "Both verses" : "Every verse" },
                                    ]
                                  : [],
                          versesValue: this.forVerses,
                          languages: offeredLanguages(
                              languages,
                              this.words
                                  .filter(({ part }) => part === selected.parts[0])
                                  .map(({ language }) => language),
                              this.guess
                          ).map((language) => ({ language, name: languageName(language) })),
                          canClear: JSON.stringify(this.cleared(selected)) !== JSON.stringify(languages),
                      },
                  }
                : {}),
            changes: languages.changes.map((change) => ({
                language: languageName(change.language),
                where: [
                    this.changeLabel(change),
                    partsLabel(change, names),
                    ...(change.verse !== undefined && verses.length > 1 ? [`Verse ${change.verse}`] : []),
                ].join(" · "),
            })),
            message: this.message,
            canChangeInside: Boolean(this.inside),
            canUndo: this.past.length > 0,
        };
    }

    private partChoices(selected: Selected, names: ScoreNames): Choice[] {
        if (selected.parts.length === this.score.parts.length) return [{ value: "these", label: "All parts" }];
        const label = partsLabel({ parts: selected.parts.map((part) => ({ part })) }, names);
        const these = { value: "these", label: selected.parts.length === 1 ? `${label} only` : label };
        if (selected.place.kind !== "words") return [these, { value: "all", label: "All parts" }];
        return this.partsWithSameWords(selected).length > selected.parts.length
            ? [these, { value: "all", label: "Same words in every part" }]
            : [these];
    }

    choosePartsFor(value: string): void {
        this.forParts = value === "all" ? "all" : "these";
    }

    chooseVersesFor(value: string): void {
        this.forVerses = value === "one" ? "one" : "every";
    }

    // Choices. Each gives what the score is to keep from now on.

    private keep(next: LyricsLanguages, message: string): string {
        this.past.push(this.saved);
        this.take(savedLanguages(next, this.names()));
        this.say(message);
        return this.saved;
    }

    private say(message: string): void {
        this.message = message;
        this.inside = undefined;
    }

    sing(language: string): string {
        if (!this.selected) return this.saved;
        const target = this.target(this.selected);
        const inside = choicesInside(this.languages, target, language, this.shape());
        const message = chosenMessage(this.title(this.selected), language, inside);
        const saved = this.keep(choose(this.languages, target, language, this.shape()), message);
        if (inside.length) this.inside = { target, language };
        return saved;
    }

    changeInside(): string {
        if (!this.inside) return this.saved;
        const { target, language } = this.inside;
        const inside = choicesInside(this.languages, target, language, this.shape());
        const changes = this.languages.changes.filter((change) => inside.indexOf(change) < 0);
        return this.keep({ ...this.languages, changes }, `Everything there is sung in ${languageName(language)}.`);
    }

    singSongIn(language: string): string {
        const next = choose(this.languages, { place: { kind: "part" } }, language, this.shape());
        return this.keep(next, `The song is sung in ${languageName(language)}.`);
    }

    automatic(): string {
        if (!this.selected) return this.saved;
        return this.keep(this.cleared(this.selected), `${this.title(this.selected)}: automatic.`);
    }

    remove(index: number): string {
        const gone = this.languages.changes[index];
        if (!gone) return this.saved;
        const changes = this.languages.changes.filter((change) => change !== gone);
        return this.keep(
            { ...this.languages, changes },
            `${languageName(gone.language)} removed from ${this.changeLabel(gone)}.`
        );
    }

    undo(): string {
        const before = this.past.pop();
        if (before === undefined) return this.saved;
        this.take(before);
        this.say("Undone.");
        return this.saved;
    }

    /** Where a listed change is, to select it in the score: ticks, without `to` for the score's end, and its parts. */
    placeOfChange(index: number): { from: number; to?: number; parts: number[] } | undefined {
        const change = this.languages.changes[index];
        if (!change) return undefined;
        const { bars } = this.score;
        const parts = this.score.parts.map((part) => part.index).filter((part) => isForPart(change.parts, { part }));
        const { place } = change;
        if (place.kind === "part") return { from: 0, parts };
        const tickOf = ({ bar, at }: ScorePosition) =>
            bars[bar] ? bars[bar].start + Math.round(at * TICKS) : undefined;
        const from = tickOf(place.kind === "bars" ? { bar: place.from, at: 0 } : place.from);
        if (from === undefined) return undefined;
        if (place.kind === "bars") return { from, to: bars[place.to + 1]?.start, parts };
        // Up to the word after it.
        const next = this.words
            .filter((word) => parts.indexOf(word.part) >= 0 && comparePositions(word.from, place.to) > 0)
            .map((word) => word.from)
            .sort(comparePositions)[0];
        return { from, to: next && tickOf(next), parts };
    }
}

/** Syllables as text, words apart. */
const wordsIn = (syllables: PanelScore["lines"][number]["syllables"]): string =>
    syllables.map(([, , isHyphened, text]) => (isHyphened ? text : `${text} `)).join("");

export const searchLanguages = (search: string) => filterLanguages(search);
