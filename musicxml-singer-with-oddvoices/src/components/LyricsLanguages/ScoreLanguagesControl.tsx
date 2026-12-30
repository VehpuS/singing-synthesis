import React from "react";
import { Box, Button, Typography } from "@mui/material";
import TranslateIcon from "@mui/icons-material/Translate";

import type { LyricsLanguages } from "../../lyricsLanguages";
import { languageName } from "../LanguageDialog/languageNames";

export interface ScoreLanguagesControlProps {
    languages: LyricsLanguages;
    onOpen: (button: HTMLElement) => void;
}

/**
 * The line above the parts of a score with words (align-lyrics-languages): the song's language, whether it was guessed,
 * how many changes there are, and the way to choose. It shows whatever the parts' voices are, since a wrong guess is
 * heard in every voice.
 */
export const ScoreLanguagesControl: React.FC<ScoreLanguagesControlProps> = ({ languages, onOpen }) => {
    const { song, changes } = languages;
    return (
        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 2, rowGap: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
                The lyrics are sung in{" "}
                <Typography component="strong" variant="body2" color="text.primary" fontWeight={500}>
                    {languageName(song.language)}
                </Typography>
                {song.guessed && " (guessed from the lyrics)"}
                {changes.length > 0 && `, with ${changes.length} ${changes.length === 1 ? "change" : "changes"}`}
            </Typography>
            <Button
                startIcon={<TranslateIcon />}
                onClick={(event) => onOpen(event.currentTarget)}
                sx={{ minHeight: 44 }}
            >
                Lyrics languages
            </Button>
        </Box>
    );
};
