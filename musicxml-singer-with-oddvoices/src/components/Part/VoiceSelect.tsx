import React from "react";
import { Box, MenuItem, Select, Typography } from "@mui/material";
import { map } from "lodash";

import { Voice, menuVoices } from "../../oddvoices/oddvoicesUtils";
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
            {map(menuVoices, (voice) => (
                <MenuItem key={voice} value={voice}>
                    {voice}
                </MenuItem>
            ))}
        </Select>
    );
};
