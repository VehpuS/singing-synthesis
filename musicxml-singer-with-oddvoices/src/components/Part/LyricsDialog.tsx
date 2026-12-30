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

import { useLayout } from "../../layout/useLayout";
import { useKeepCaretInView } from "./useKeepCaretInView";
import { syllableHint } from "./syllableHint";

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
    onSave: (lyrics: string) => void;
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
    useKeepCaretInView(fieldRef, contentRef, open);
    // Each opening starts from the part's lyrics as they are.
    React.useEffect(() => {
        if (open) setDraft(lyrics);
    }, [open, lyrics]);

    const changed = draft.trim() !== "" && draft !== lyrics;
    const canRestore = !!generatedLyrics && (generatedLyrics !== lyrics || generatedLyrics !== draft);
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
                    <Typography variant="body2" color="text.secondary" sx={{ marginBlockStart: 1.5 }}>
                        To sing some words in another language, use Lyrics languages in the part&rsquo;s menu.
                    </Typography>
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
                    <Button variant="contained" disabled={!changed} onClick={() => onSave(draft)}>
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
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setConfirmRestore(false)}>Keep my lyrics</Button>
                    <Button
                        variant="contained"
                        onClick={() => {
                            setConfirmRestore(false);
                            if (generatedLyrics) onSave(generatedLyrics);
                        }}
                    >
                        Restore
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
};
