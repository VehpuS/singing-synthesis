import React from "react";
import { Box } from "@mui/material";

import type { ScorePosition } from "../../lyricsLanguages";
import { minTarget, radii } from "../../theme";
import type { LyricsWord } from "../App/readScore";
import { languageName } from "../LanguageDialog/languageNames";
import { type Selection, isBarSelected, isWordSelected } from "./selection";

export interface WordsByBarProps {
    words: LyricsWord[];
    /** Each bar's printed number. */
    bars: readonly string[];
    /** The song's language, which needs no mention. */
    songLanguage: string;
    selection?: Selection;
    /** A bar's number or a word was pressed; with `extend`, the selection stretches to it. */
    onPress: (kind: Selection["kind"], at: ScorePosition, extend: boolean) => void;
}

interface Item {
    key: string;
    kind: Selection["kind"];
    at: ScorePosition;
}

const itemKey = (kind: Selection["kind"], { bar, at }: ScorePosition) => `${kind} ${bar} ${at}`;

/**
 * A part's words, bar by bar, to select from (align-lyrics-languages, design Decision 2). The bars' numbers and the
 * words are toggle buttons, with one Tab stop among them: the arrow keys move along, up and down go to the bar before
 * and after, and with Shift they select on the way. A language is written wherever it isn't the song's.
 */
export const WordsByBar: React.FC<WordsByBarProps> = ({ words, bars, songLanguage, selection, onPress }) => {
    const byBar = React.useMemo(() => {
        const groups = new Map<number, LyricsWord[]>();
        for (const word of words) groups.set(word.from.bar, [...(groups.get(word.from.bar) ?? []), word]);
        return [...groups];
    }, [words]);
    const items = React.useMemo(
        () =>
            byBar.flatMap(([bar, inBar]): Item[] => [
                { key: itemKey("bars", { bar, at: 0 }), kind: "bars", at: { bar, at: 0 } },
                ...inBar.map(({ from }): Item => ({ key: itemKey("words", from), kind: "words", at: from })),
            ]),
        [byBar]
    );
    const listRef = React.useRef<HTMLDivElement>(null);
    const [focused, setFocused] = React.useState<string>();
    const tabStop = items.some(({ key }) => key === focused) ? focused : items[0]?.key;

    const moveTo = (index: number, select: boolean) => {
        const item = items[index];
        if (!item) return;
        setFocused(item.key);
        listRef.current?.querySelector<HTMLElement>(`[data-item="${item.key}"]`)?.focus();
        if (select) onPress(item.kind, item.at, true);
    };
    const onKeyDown = (event: React.KeyboardEvent) => {
        const index = items.findIndex(({ key }) => key === tabStop);
        const { kind } = items[index] ?? {};
        // With Shift, on to the next of the same kind: from word to word, or from bar to bar.
        const next = (step: 1 | -1, wanted: Selection["kind"] | undefined) => {
            for (let i = index + step; i >= 0 && i < items.length; i += step) {
                if (!wanted || items[i].kind === wanted) return i;
            }
            return -1;
        };
        const target = {
            ArrowRight: () => next(1, event.shiftKey ? kind : undefined),
            ArrowLeft: () => next(-1, event.shiftKey ? kind : undefined),
            ArrowDown: () => next(1, "bars"),
            ArrowUp: () => next(-1, "bars"),
            Home: () => 0,
            End: () => items.length - 1,
        }[event.key];
        if (!target) return;
        event.preventDefault();
        const to = target();
        moveTo(to, event.shiftKey && items[to]?.kind === kind);
    };
    const button = (kind: Selection["kind"], at: ScorePosition, isSelected: boolean, name: string) => {
        const key = itemKey(kind, at);
        return {
            type: "button" as const,
            "data-item": key,
            "aria-pressed": isSelected,
            "aria-label": name,
            tabIndex: key === tabStop ? 0 : -1,
            onFocus: () => setFocused(key),
            onClick: (event: React.MouseEvent) => onPress(kind, at, event.shiftKey),
        };
    };

    return (
        <Box
            ref={listRef}
            onKeyDown={onKeyDown}
            role="group"
            aria-label="Words by bar"
            sx={(theme) => ({
                display: "flex",
                flexWrap: "wrap",
                gap: 1,
                "& [data-bar]": {
                    display: "grid",
                    alignContent: "start",
                    minWidth: 0,
                    padding: 0.5,
                    border: 1,
                    borderColor: "divider",
                    borderRadius: `${radii.sm}px`,
                },
                "& [data-other]": { backgroundColor: "action.selected" },
                "& [data-words]": { display: "flex", flexWrap: "wrap", gap: 0.25 },
                "& button": {
                    ...theme.typography.body1,
                    display: "grid",
                    alignContent: "center",
                    justifyItems: "center",
                    minHeight: minTarget,
                    minWidth: minTarget,
                    paddingInline: 1,
                    border: 0,
                    borderRadius: `${radii.sm}px`,
                    background: "none",
                    color: "text.primary",
                    cursor: "pointer",
                    overflowWrap: "anywhere",
                },
                "& button small": { ...theme.typography.caption, color: "text.secondary" },
                "& button[data-item^=bars]": {
                    ...theme.typography.body2,
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    fontWeight: 600,
                },
                "& button:focus-visible": {
                    outline: `3px solid ${theme.palette.primary.main}`,
                    outlineOffset: 2,
                    zIndex: 1,
                },
                "& button[aria-pressed=true], & button[aria-pressed=true] small": {
                    backgroundColor: "primary.main",
                    color: "primary.contrastText",
                },
            })}
        >
            {byBar.map(([bar, inBar]) => {
                // One language for all of the bar's words is said once, beside its number.
                const [{ language: first }] = inBar;
                const whole = first !== songLanguage && inBar.every(({ language }) => language && language === first);
                const nameOf = (language: string | undefined) =>
                    language ? languageName(language) : "Mixed languages";
                const barName = `Bar ${bars[bar] ?? bar + 1}`;
                return (
                    <div key={bar} data-bar role="group" aria-label={barName} {...(whole ? { "data-other": "" } : {})}>
                        <button
                            {...button(
                                "bars",
                                { bar, at: 0 },
                                isBarSelected(selection, bar),
                                whole ? `${barName}, ${nameOf(first)}` : barName
                            )}
                        >
                            {bars[bar] ?? bar + 1}
                            {whole && (
                                <>
                                    {" "}
                                    <small>{nameOf(first)}</small>
                                </>
                            )}
                        </button>
                        <div data-words>
                            {inBar.map((word) => {
                                const isOther = !whole && word.language !== songLanguage;
                                return (
                                    <button
                                        key={word.from.at}
                                        {...button(
                                            "words",
                                            word.from,
                                            isWordSelected(selection, word),
                                            // The language next to the word, as on the button, so that voice control finds it.
                                            `${word.text}, ${nameOf(word.language)}, ${barName.toLowerCase()}`
                                        )}
                                        {...(isOther ? { "data-other": "" } : {})}
                                    >
                                        <span dir="auto">{word.text}</span>
                                        {isOther && (
                                            <>
                                                {" "}
                                                <small>{nameOf(word.language)}</small>
                                            </>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
        </Box>
    );
};
