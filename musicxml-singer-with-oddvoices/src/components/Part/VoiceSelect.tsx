import React from "react";
import { Box, ListItemText, ListSubheader, MenuItem, Select, Typography } from "@mui/material";

import { Voice, voiceDescriptions, voiceGroups } from "../../oddvoices/oddvoicesUtils";
import { minTarget } from "../../theme";

export interface VoiceSelectProps {
    splitIndex: number;
    /** The part's name as shown on its card, for the select's accessible name "Voice for <part>". */
    partLabel: string;
    customVoiceForPart?: Voice;
    /** Unavailable while the part's first audio is generating. */
    disabled?: boolean;
    setCustomVoicePerPart: React.Dispatch<React.SetStateAction<Array<Voice | undefined>>>;
}

interface VoiceGroupLabelProps {
    id: string;
    label: string;
    /** The ids of the group's options, which the group owns in the accessibility tree. */
    optionIds: string[];
}

/**
 * A group label in the Voice menu (design Decision 6). `Select` gives each child `role="option"` and a click handler
 * that would choose an empty value, so this takes none of the props `Select` adds: it is a group that owns its
 * options (announced as their group), not focusable, and skipped by the arrow keys.
 */
const VoiceGroupLabel = ({ id, label, optionIds }: VoiceGroupLabelProps) => (
    <ListSubheader id={id} role="group" aria-label={label} aria-owns={optionIds.join(" ")} sx={{ lineHeight: "36px" }}>
        {label}
    </ListSubheader>
);
VoiceGroupLabel.muiSkipListHighlight = true;

export const VoiceSelect: React.FC<VoiceSelectProps> = ({
    customVoiceForPart,
    splitIndex,
    partLabel,
    disabled,
    setCustomVoicePerPart,
}) => {
    const setCustomVoiceForPart = React.useCallback(
        (voice: Voice) =>
            setCustomVoicePerPart((prev) => {
                prev[splitIndex] = voice;
                return [...prev];
            }),
        [setCustomVoicePerPart, splitIndex]
    );

    const idPrefix = React.useId();
    const optionId = (voice: Voice) => `${idPrefix}-voice-${voice}`;
    const menuItems = voiceGroups.flatMap(({ engine, label, voices }) => [
        <VoiceGroupLabel
            key={`group-${engine}`}
            id={`${idPrefix}-group-${engine}`}
            label={label}
            optionIds={voices.map(optionId)}
        />,
        ...voices.map((voice) => {
            const description = voiceDescriptions[voice];
            return (
                <MenuItem
                    key={voice}
                    value={voice}
                    id={optionId(voice)}
                    // Named by the voice alone; the description is read after it.
                    aria-labelledby={`${optionId(voice)}-name`}
                    aria-describedby={description ? `${optionId(voice)}-description` : undefined}
                >
                    <ListItemText
                        primary={voice}
                        secondary={description}
                        primaryTypographyProps={{ id: `${optionId(voice)}-name` }}
                        secondaryTypographyProps={{ id: `${optionId(voice)}-description` }}
                        sx={{ my: 0 }}
                    />
                </MenuItem>
            );
        }),
    ]);

    return (
        <Select
            value={customVoiceForPart ?? Voice.air}
            disabled={disabled}
            size="small"
            inputProps={{ "aria-label": `Voice for ${partLabel}` }}
            onChange={(e) => setCustomVoiceForPart?.(e.target.value as Voice)}
            // The visible label "Voice" sits above the value, inside the control (approved mockup), so the control
            // is labeled without a floating label taking extra height.
            renderValue={(voice) => (
                <Box sx={{ display: "grid", lineHeight: 1.1 }}>
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ lineHeight: 1.2 }}>
                        Voice
                    </Typography>
                    <Typography component="span" variant="body2" data-voice-value sx={{ lineHeight: 1.2 }}>
                        {voice}
                    </Typography>
                </Box>
            )}
            sx={{
                flex: "none",
                // The combobox itself (inside the outline) is the full target.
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
            {menuItems}
        </Select>
    );
};
