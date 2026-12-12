import React from "react";
import { Box, Chip, CircularProgress, Typography } from "@mui/material";

import type { PartLabels } from "./partLabels";
import type { PartStatus } from "./partStatus";

export interface PartHeaderProps {
    labels: PartLabels;
    status: PartStatus;
    /** The heading's id, which names the card's region. */
    headingId: string;
}

/**
 * The top of a part card: the part's name (level-2 heading), the voice and chord level of a split part as secondary
 * text, and a status chip when there is something to say ("Generating…", "Failed", "Muted", …). Not interactive.
 */
export const PartHeader: React.FC<PartHeaderProps> = ({ labels, status, headingId }) => (
    <Box sx={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", columnGap: 1, rowGap: 0.5, minHeight: 28 }}>
        <Typography variant="subtitle1" component="h2" id={headingId} sx={{ margin: 0 }}>
            {labels.name}
        </Typography>
        {labels.detail && (
            <Typography variant="body2" component="p" color="text.secondary">
                {labels.detail}
            </Typography>
        )}
        {status.chip && (
            <Chip
                size="small"
                variant="outlined"
                color={status.chip.error ? "error" : "default"}
                label={status.chip.text}
                data-part-status
                icon={status.chip.busy ? <CircularProgress size={12} color="inherit" aria-hidden="true" /> : undefined}
                sx={{ marginInlineStart: "auto", alignSelf: "center" }}
            />
        )}
    </Box>
);
