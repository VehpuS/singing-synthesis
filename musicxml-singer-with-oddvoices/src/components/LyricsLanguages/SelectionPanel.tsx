import React from "react";
import { Box, Button, IconButton, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";

import { languageName } from "../LanguageDialog/languageNames";

export interface Choice<Value extends string> {
    value: Value;
    label: string;
}

/** The part whose words are shown, every part, or those of the change that was picked from the list. */
export type PartsChoice = "these" | "all" | "listed";

export interface SelectionPanelProps {
    /** What is selected: "Bars 5 to 6". */
    title: string;
    /** Whom the language is for. A group with one choice only isn't asked. */
    parts: Array<Choice<PartsChoice>>;
    partsValue: PartsChoice;
    onParts: (value: PartsChoice) => void;
    verses: Array<Choice<"one" | "every">>;
    versesValue: "one" | "every";
    onVerses: (value: "one" | "every") => void;
    /** The languages to offer at once: those the song has already. */
    languages: string[];
    onLanguage: (language: string) => void;
    onOther: (event: React.MouseEvent<HTMLButtonElement>) => void;
    /** Takes choices away; absent where there are none to take. */
    onAutomatic?: () => void;
    onClear: () => void;
}

const Choices = <Value extends string>({
    label,
    choices,
    value,
    onChange,
}: {
    label: string;
    choices: Array<Choice<Value>>;
    value: Value;
    onChange: (value: Value) => void;
}) => (
    <ToggleButtonGroup
        exclusive
        size="small"
        aria-label={label}
        value={value}
        onChange={(_, chosen: Value | null) => chosen && onChange(chosen)}
    >
        {choices.map((choice) => (
            <ToggleButton key={choice.value} value={choice.value} sx={{ textTransform: "none" }}>
                {choice.label}
            </ToggleButton>
        ))}
    </ToggleButtonGroup>
);

/** What to do with the selection: whom it is for, and the languages to sing it in. */
export const SelectionPanel: React.FC<SelectionPanelProps> = ({
    title,
    parts,
    partsValue,
    onParts,
    verses,
    versesValue,
    onVerses,
    languages,
    onLanguage,
    onOther,
    onAutomatic,
    onClear,
}) => {
    const titleId = React.useId();
    const singId = React.useId();
    return (
        <Box component="section" aria-labelledby={titleId} sx={{ display: "grid", gap: 1 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Typography
                    id={titleId}
                    component="h3"
                    variant="subtitle1"
                    dir="auto"
                    sx={{ flexGrow: 1, minWidth: 0 }}
                >
                    {title}
                </Typography>
                <IconButton aria-label="Clear the selection" onClick={onClear}>
                    <CloseIcon />
                </IconButton>
            </Box>
            {(parts.length > 1 || verses.length > 1) && (
                <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
                    <Typography variant="body2" color="text.secondary">
                        For
                    </Typography>
                    {parts.length > 1 && (
                        <Choices label="Parts" choices={parts} value={partsValue} onChange={onParts} />
                    )}
                    {verses.length > 1 && (
                        <Choices label="Verses" choices={verses} value={versesValue} onChange={onVerses} />
                    )}
                </Box>
            )}
            <Box
                role="group"
                aria-labelledby={singId}
                sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}
            >
                <Typography id={singId} variant="body2" color="text.secondary">
                    Sing in
                </Typography>
                {languages.map((language) => (
                    <Button key={language} variant="outlined" onClick={() => onLanguage(language)}>
                        {languageName(language)}
                    </Button>
                ))}
                <Button variant="outlined" onClick={onOther}>
                    Other…
                </Button>
                <Button variant="outlined" disabled={!onAutomatic} onClick={onAutomatic}>
                    Automatic
                </Button>
            </Box>
        </Box>
    );
};
