import React from "react";
import { Box, Button, Typography } from "@mui/material";

import type { Layout } from "../../layout/useLayout";

export interface EmptyStateProps {
    layout: Layout;
    /** The primary "Upload MusicXML" button. */
    upload: React.ReactNode;
    onTrySample: () => void;
    /** Whether the app can take a score yet ("Try a sample" waits like Upload does). */
    disabled?: boolean;
}

/**
 * What a first visit sees (spec: Empty state leads to upload): what the app does, what a MusicXML file is, one
 * primary Upload, and a sample score to try. On desktop the box also says a file can be dropped anywhere.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({ layout, upload, onTrySample, disabled = false }) => (
    <Box
        component="section"
        aria-labelledby="empty-state-title"
        sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 2,
            marginInline: "auto",
            maxWidth: 560,
            paddingBlock: layout === "landscape" ? 2 : 5,
            paddingInline: 3,
            ...(layout === "desktop" && {
                marginBlockStart: 6,
                border: 2,
                borderStyle: "dashed",
                borderColor: "divider",
                borderRadius: 2,
            }),
        }}
    >
        <Typography id="empty-state-title" component="h2" variant="h5" sx={{ fontWeight: 600 }}>
            Hear every part of your choir score
        </Typography>
        <Typography color="text.secondary">
            Upload a score and each part is sung by a synthetic voice, which you can play together, mute or solo, and
            download.
        </Typography>
        <Typography color="text.secondary" variant="body2">
            MusicXML is the score format MuseScore, Sibelius, Finale and Dorico export (File → Export → MusicXML).
        </Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 1.5, marginBlockStart: 1 }}>
            {upload}
            <Button variant="text" size="large" onClick={onTrySample} disabled={disabled}>
                Try a sample score
            </Button>
        </Box>
        {layout === "desktop" && (
            <Typography color="text.secondary" variant="body2">
                or drop a .musicxml file anywhere on this window
            </Typography>
        )}
    </Box>
);
