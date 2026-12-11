import React from "react";
import { Box, Typography } from "@mui/material";

import type { Layout } from "../../layout/useLayout";

export interface TopBarProps {
    layout: Layout;
    /** The status area: its line goes in the grid area "status", its error in "alert" (see `StatusArea`). */
    status: React.ReactNode;
    /** Buttons at the end of the bar (Upload, and later Score). */
    actions?: React.ReactNode;
}

/** Bar heights per layout (design Decision 2). */
const TOP_BAR_HEIGHT: Record<Layout, number> = { portrait: 56, landscape: 48, desktop: 64 };

/** The top bar: app title, status and actions in one row, with a status error on its own row below. */
export const TopBar: React.FC<TopBarProps> = ({ layout, status, actions }) => (
    <Box
        sx={{
            display: "grid",
            // The title gives way first (ellipsis), so the bar never overflows a 320 px screen.
            gridTemplateColumns: "minmax(0, max-content) minmax(0, 1fr) auto",
            gridTemplateAreas: '"title status actions" "alert alert alert"',
            gridTemplateRows: `${TOP_BAR_HEIGHT[layout]}px auto`,
            alignItems: "center",
            columnGap: 2,
            paddingInline: 2,
            "& .MuiAlert-root": { marginBlockEnd: 1 },
        }}
    >
        <Typography component="h1" variant="h6" noWrap sx={{ gridArea: "title", fontSize: "1.125rem" }}>
            {/* Phone portrait has room for the short name only (mockup, task 1.2). */}
            {layout === "portrait" ? "Singer" : "MusicXML Singer"}
        </Typography>
        {status}
        <Box sx={{ gridArea: "actions", display: "flex", alignItems: "center", gap: 1 }}>{actions}</Box>
    </Box>
);
