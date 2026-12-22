import React from "react";
import { Box, Button, Typography } from "@mui/material";
import TranslateIcon from "@mui/icons-material/Translate";

import { LanguageDialog } from ".";
import { languageName } from "./languageNames";

export interface ScoreLanguageControlProps {
    /** The language the score's lyrics are sung in, by Sinsy and by oddvoices' pronunciation. */
    language: string;
    /** Whether it is the app's guess from the lyrics, not the user's choice. */
    guessed: boolean;
    onChange: (language: string) => void;
}

/**
 * The score's lyrics language (sinsy-languages 5.2), above the parts while it matters to any part (sung by Sinsy, or by
 * oddvoices on words that aren't English; oddvoices-other-scripts 4.5): the language, whether it was guessed, and a
 * button that opens the language picker. A part can still have its own language, from its "More actions" menu.
 */
export const ScoreLanguageControl: React.FC<ScoreLanguageControlProps> = ({ language, guessed, onChange }) => {
    const [open, setOpen] = React.useState(false);
    const buttonRef = React.useRef<HTMLButtonElement>(null);
    return (
        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 2, rowGap: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
                The lyrics are sung in{" "}
                <Typography component="strong" variant="body2" color="text.primary" fontWeight={500}>
                    {languageName(language)}
                </Typography>
                {guessed && " (guessed from the lyrics)"}
            </Typography>
            <Button ref={buttonRef} startIcon={<TranslateIcon />} onClick={() => setOpen(true)} sx={{ minHeight: 44 }}>
                Change lyrics language
            </Button>
            <LanguageDialog
                open={open}
                title="Lyrics language"
                value={language}
                onChoose={(chosen) => {
                    setOpen(false);
                    if (chosen && (chosen !== language || guessed)) onChange(chosen);
                }}
                onClose={() => setOpen(false)}
                returnFocusTo={buttonRef}
            />
        </Box>
    );
};
