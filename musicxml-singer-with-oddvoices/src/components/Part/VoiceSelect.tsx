import React from "react";
import { MenuItem, Select } from "@mui/material";
import { map } from "lodash";

import { Voice, allVoices } from "../../oddvoices/oddvoicesUtils";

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
            inputProps={{ "aria-label": `Voice for ${partLabel}` }}
            onChange={(e) => setCustomVoiceForPart?.(e.target.value as Voice)}
        >
            {map(allVoices, (voice) => (
                <MenuItem key={voice} value={voice}>
                    {voice}
                </MenuItem>
            ))}
        </Select>
    );
};
