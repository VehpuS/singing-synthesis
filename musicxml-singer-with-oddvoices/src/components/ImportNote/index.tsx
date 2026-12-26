import React from "react";
import { Box, Typography } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

export interface ImportNoteProps {
    /** What the app left out of the open song; undefined when there is nothing to say. */
    text: string | undefined;
}

/**
 * The line above the parts of a song from a singing editor that says what the app doesn't use from it
 * (import-utau-projects, Decision 6). The live region is always on the page, so screen readers hear the text once, when
 * it comes. Empty, it is out of the flow and takes no room in the parent's gaps.
 */
export const ImportNote: React.FC<ImportNoteProps> = ({ text }) => (
    <Box
        role="status"
        // Closer to the parts below than the parent's gap: it belongs to them.
        sx={
            text ? { display: "flex", alignItems: "flex-start", gap: 1, marginBottom: -1.75 } : { position: "absolute" }
        }
    >
        {text && (
            <>
                <InfoOutlinedIcon aria-hidden fontSize="small" sx={{ color: "text.secondary" }} />
                <Typography variant="body2" color="text.secondary">
                    {text}
                </Typography>
            </>
        )}
    </Box>
);
