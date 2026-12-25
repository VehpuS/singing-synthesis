import React from "react";
import {
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    MenuItem,
    Select,
    Typography,
} from "@mui/material";

import type { VerseChoice } from "../../musicXmlParsing/playOrder";
import { minTarget } from "../../theme";
import type { ScoreVerses } from "../App/readScore";

/** A way to sing a score with several verses, as the control names it. */
const verseChoiceLabel = (choice: VerseChoice): string => {
    if (choice === "every") return "All, one after another";
    if (choice === "written") return "As the repeats are written";
    return `Verse ${choice}`;
};

export interface ScoreVersesControlProps {
    verses: ScoreVerses;
    /** Whether the user edited any part's lyrics, which singing other verses would replace: asked about first. */
    editedLyrics: boolean;
    onChange: (choice: VerseChoice) => void;
}

/**
 * Which verses a score with several of them sings (sing-repeats-and-verses 2.2), above the parts: every verse in turn, or
 * once through with one of them. Shown only for such a score.
 */
export const ScoreVersesControl: React.FC<ScoreVersesControlProps> = ({ verses, editedLyrics, onChange }) => {
    // The choice waiting for the user's word that their edited lyrics may go.
    const [asking, setAsking] = React.useState<VerseChoice>();
    const titleId = React.useId();
    const textId = React.useId();
    const choose = (value: string) => {
        const choice = verses.choices.find((c) => String(c) === value);
        if (choice === undefined || choice === verses.choice) return;
        if (editedLyrics) setAsking(choice);
        else onChange(choice);
    };
    return (
        <>
            <Select
                value={String(verses.choice)}
                size="small"
                inputProps={{ "aria-label": "Verses" }}
                onChange={(event) => choose(event.target.value)}
                // The label sits above the value, inside the control, as on the parts' Voice.
                renderValue={() => (
                    <Box sx={{ display: "grid", lineHeight: 1.1 }}>
                        <Typography component="span" variant="caption" color="text.secondary" sx={{ lineHeight: 1.2 }}>
                            Verses
                        </Typography>
                        <Typography component="span" variant="body2" sx={{ lineHeight: 1.2 }}>
                            {verseChoiceLabel(verses.choice)}
                        </Typography>
                    </Box>
                )}
                sx={{
                    alignSelf: "flex-start",
                    // Doubled class: MUI sets the min height with `.MuiSelect-select.MuiSelect-select`.
                    "& .MuiSelect-select.MuiSelect-select": {
                        boxSizing: "border-box",
                        minHeight: minTarget,
                        display: "flex",
                        alignItems: "center",
                        paddingBlock: 0.5,
                    },
                }}
            >
                {verses.choices.map((choice) => (
                    <MenuItem key={choice} value={String(choice)} sx={{ minHeight: minTarget }}>
                        {verseChoiceLabel(choice)}
                    </MenuItem>
                ))}
            </Select>
            <Dialog
                open={asking !== undefined}
                onClose={() => setAsking(undefined)}
                aria-labelledby={titleId}
                aria-describedby={textId}
            >
                <DialogTitle id={titleId}>Replace your lyrics?</DialogTitle>
                <DialogContent>
                    <DialogContentText id={textId}>
                        Changing the verses puts the score&rsquo;s own lyrics back in every part, so your edited lyrics
                        will be lost.
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setAsking(undefined)}>Keep my lyrics</Button>
                    <Button
                        onClick={() => {
                            onChange(asking!);
                            setAsking(undefined);
                        }}
                    >
                        Change verses
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
};
