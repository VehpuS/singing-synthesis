import React from "react";
import {
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    TextField,
    Typography,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";

import { useLayout } from "../../layout/useLayout";
import { useKeepCaretInView } from "./useKeepCaretInView";
import { syllableHint } from "./syllableHint";
import type { LyricsWord } from "../App/readScore";
import { LanguageDialog } from "../LanguageDialog";
import { languageName } from "../LanguageDialog/languageNames";
import { type WordLanguages, sameWordLanguages } from "./wordLanguages";

export interface LyricsDialogProps {
    open: boolean;
    /** The part's full label, in the title. */
    partLabel: string;
    /** The part's lyrics now. */
    lyrics: string;
    /** The lyrics the score gave the part, for "Restore generated lyrics". */
    generatedLyrics?: string;
    /**
     * Set when the part is sung by Sinsy: how many syllables it sings. Sinsy takes the lyrics one syllable per note
     * that starts one, so the field says how many the part needs and how many the lyrics have.
     */
    syllableCount?: number;
    /**
     * Set when the part is sung by Sinsy (sinsy-languages 5.5): the words of lyrics as they stand, each with its
     * language, given the user's word languages. The dialog lists them, and tapping one picks its language.
     */
    wordsOf?: (lyrics: string, wordLanguages: WordLanguages) => LyricsWord[];
    /** The languages the user chose for single syllables so far. */
    wordLanguages?: WordLanguages;
    /** Saves the lyrics, and with `wordsOf` the word languages chosen. */
    onSave: (lyrics: string, wordLanguages?: WordLanguages) => void;
    onClose: () => void;
    /** Where focus goes when the dialog has closed: the menu button that opened it. */
    returnFocusTo?: React.RefObject<HTMLElement>;
}

/**
 * Edits a part's lyrics (`part-cards` "Lyrics are edited in a dialog"): a labeled field, Save as the only primary
 * action (disabled until the text changes), Cancel, and "Restore generated lyrics" after a confirmation. Fills the
 * screen in phone portrait, where the actions stay above the on-screen keyboard (`useKeepCaretInView` follows the
 * window and the visual viewport). Focus returns to the menu button when it closes.
 */
export const LyricsDialog: React.FC<LyricsDialogProps> = ({
    open,
    partLabel,
    lyrics,
    generatedLyrics,
    syllableCount,
    wordsOf,
    wordLanguages,
    onSave,
    onClose,
    returnFocusTo,
}) => {
    const fullScreen = useLayout() === "portrait";
    const [draft, setDraft] = React.useState(lyrics);
    const [confirmRestore, setConfirmRestore] = React.useState(false);
    const titleId = React.useId();
    const fieldRef = React.useRef<HTMLTextAreaElement>(null);
    const contentRef = React.useRef<HTMLDivElement>(null);
    const wordsHeadingId = React.useId();
    useKeepCaretInView(fieldRef, contentRef, open);
    // The word languages chosen in this opening, saved with the lyrics (task 5.5).
    const [chosen, setChosen] = React.useState<WordLanguages>(wordLanguages ?? {});
    // The word whose language is being picked, and its button, which takes focus back.
    // The word stays after the picker closes, so its title doesn't change while it fades out.
    const [picking, setPicking] = React.useState<LyricsWord>();
    const [pickerOpen, setPickerOpen] = React.useState(false);
    const wordButtonRef = React.useRef<HTMLElement | null>(null);
    // Each opening starts from the part's lyrics as they are.
    React.useEffect(() => {
        if (open) setDraft(lyrics);
    }, [open, lyrics]);
    React.useEffect(() => {
        if (open) setChosen(wordLanguages ?? {});
    }, [open, wordLanguages]);
    const words = React.useMemo(() => wordsOf?.(draft, chosen) ?? [], [wordsOf, draft, chosen]);

    const anyChosen = Object.keys(wordLanguages ?? {}).length > 0;
    const changed = draft.trim() !== "" && (draft !== lyrics || !sameWordLanguages(chosen, wordLanguages));
    const canRestore =
        (!!generatedLyrics && (generatedLyrics !== lyrics || generatedLyrics !== draft)) ||
        (!!wordsOf && !!generatedLyrics && (anyChosen || Object.keys(chosen).length > 0));
    const save = (text: string, choices: WordLanguages) => (wordsOf ? onSave(text, choices) : onSave(text));
    const choose = (word: LyricsWord, language: string | undefined) => {
        setPickerOpen(false);
        setChosen((previous) => {
            const next: Record<number, string> = { ...previous };
            for (const index of word.syllables) {
                if (language === undefined) delete next[index];
                else next[index] = language;
            }
            return next;
        });
    };
    const returnFocus = () => returnFocusTo?.current?.focus();

    return (
        <>
            <Dialog
                open={open}
                onClose={onClose}
                fullScreen={fullScreen}
                fullWidth
                maxWidth="sm"
                aria-labelledby={titleId}
                // Focus goes back to the menu button, not to the menu item that opened the dialog (gone by then).
                disableRestoreFocus
                // The field takes focus once the dialog is open (MUI first focuses the dialog itself).
                TransitionProps={{
                    onEntered: () => fieldRef.current?.focus(),
                    onExited: returnFocus,
                }}
            >
                <DialogTitle id={titleId}>Edit lyrics: {partLabel}</DialogTitle>
                <DialogContent dividers ref={contentRef}>
                    <TextField
                        label="Lyrics"
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        multiline
                        minRows={6}
                        fullWidth
                        inputRef={fieldRef}
                        helperText={syllableCount === undefined ? undefined : syllableHint(draft, syllableCount)}
                        // Keeps the caret's line clear of the actions bar when the field scrolls into view.
                        sx={{ "& textarea": { scrollMarginBlockEnd: "96px" } }}
                    />
                    {words.length > 0 && (
                        <Box component="section" aria-labelledby={wordsHeadingId} sx={{ marginBlockStart: 2 }}>
                            <Typography id={wordsHeadingId} variant="subtitle1" component="h3">
                                Language of each word
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ marginBlockEnd: 1 }}>
                                Tap a word to choose the language it is sung in.
                            </Typography>
                            <Box
                                component="ul"
                                aria-labelledby={wordsHeadingId}
                                sx={{
                                    listStyle: "none",
                                    padding: 0,
                                    margin: 0,
                                    display: "flex",
                                    flexWrap: "wrap",
                                    gap: 1,
                                }}
                            >
                                {words.map((word) => {
                                    const name = word.language ? languageName(word.language) : "Mixed languages";
                                    return (
                                        <li key={word.syllables[0]}>
                                            <Button
                                                variant="outlined"
                                                aria-label={`${word.text}: ${name}${word.chosen ? ", chosen by you" : ""}`}
                                                onClick={(event) => {
                                                    wordButtonRef.current = event.currentTarget;
                                                    setPicking(word);
                                                    setPickerOpen(true);
                                                }}
                                                sx={{
                                                    minHeight: 44,
                                                    textTransform: "none",
                                                    flexDirection: "column",
                                                    alignItems: "flex-start",
                                                    lineHeight: 1.25,
                                                }}
                                            >
                                                <Box
                                                    component="span"
                                                    sx={{ display: "flex", gap: 0.5, alignItems: "center" }}
                                                >
                                                    {word.chosen && <CheckIcon fontSize="inherit" />}
                                                    <span dir="auto">{word.text}</span>
                                                </Box>
                                                {/* A space between the word and its language, so the text
                                                    the button shows reads as two words, as its name does. */}{" "}
                                                <Box component="span" sx={{ typography: "caption" }}>
                                                    {name}
                                                </Box>
                                            </Button>
                                        </li>
                                    );
                                })}
                            </Box>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions
                    sx={{
                        flexWrap: "wrap",
                        gap: 1,
                        "& > :not(style) ~ :not(style)": { marginInlineStart: 0 },
                    }}
                >
                    <Button disabled={!canRestore} onClick={() => setConfirmRestore(true)}>
                        Restore generated lyrics
                    </Button>
                    <Box sx={{ flexGrow: 1 }} />
                    <Button onClick={onClose}>Cancel</Button>
                    <Button variant="contained" disabled={!changed} onClick={() => save(draft, chosen)}>
                        Save
                    </Button>
                </DialogActions>
            </Dialog>
            <Dialog
                open={confirmRestore}
                onClose={() => setConfirmRestore(false)}
                aria-labelledby={`${titleId}-restore`}
            >
                <DialogTitle id={`${titleId}-restore`}>Restore the generated lyrics?</DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        The lyrics of {partLabel} go back to those taken from the score, and the part is sung again.
                        {wordsOf &&
                            (anyChosen || Object.keys(chosen).length > 0) &&
                            " The languages you chose for its words go back to automatic."}
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setConfirmRestore(false)}>Keep my lyrics</Button>
                    <Button
                        variant="contained"
                        onClick={() => {
                            setConfirmRestore(false);
                            if (generatedLyrics) save(generatedLyrics, {});
                        }}
                    >
                        Restore
                    </Button>
                </DialogActions>
            </Dialog>
            {wordsOf && (
                <LanguageDialog
                    open={pickerOpen}
                    title={`Language of “${picking?.text ?? ""}”`}
                    value={picking?.chosen ? picking.language : undefined}
                    followLabel={picking?.automatic ? `Automatic (${languageName(picking.automatic)})` : "Automatic"}
                    onChoose={(language) => picking && choose(picking, language)}
                    onClose={() => setPickerOpen(false)}
                    returnFocusTo={wordButtonRef as React.RefObject<HTMLElement>}
                />
            )}
        </>
    );
};
