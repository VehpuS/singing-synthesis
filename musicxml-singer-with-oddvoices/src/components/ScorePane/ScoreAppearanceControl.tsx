import React from "react";
import { ToggleButton, ToggleButtonGroup } from "@mui/material";

import type { ScoreAppearance } from "../../theme/scoreAppearance";

const OPTIONS: ReadonlyArray<{ value: ScoreAppearance; name: string; short: string }> = [
    { value: "match", name: "Match theme", short: "Match" },
    { value: "light", name: "Light page", short: "Light" },
    { value: "dark", name: "Dark page", short: "Dark" },
];

export interface ScoreAppearanceControlProps {
    value: ScoreAppearance;
    onChange: (value: ScoreAppearance) => void;
    /** Short labels ("Match", "Light", "Dark") for a narrow pane; the accessible names stay in full. */
    compact?: boolean;
}

/** "Score appearance": Match theme, Light page or Dark page (spec: The user can choose the score's appearance). */
export const ScoreAppearanceControl: React.FC<ScoreAppearanceControlProps> = ({ value, onChange, compact = false }) => (
    <ToggleButtonGroup
        aria-label="Score appearance"
        size="small"
        exclusive
        value={value}
        // A click on the chosen option gives null: keep the choice.
        onChange={(_event, next: ScoreAppearance | null) => next && onChange(next)}
    >
        {OPTIONS.map(({ value: option, name, short }) => (
            <ToggleButton key={option} value={option} aria-label={name} sx={{ paddingInline: 1.25 }}>
                {compact ? short : name}
            </ToggleButton>
        ))}
    </ToggleButtonGroup>
);
