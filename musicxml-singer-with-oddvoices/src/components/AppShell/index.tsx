import React from "react";
import { Box } from "@mui/material";

import type { Layout } from "../../layout/useLayout";

export interface AppShellProps {
    layout: Layout;
    /** The top bar. */
    top: React.ReactNode;
    /** The content between the bars; it scrolls on its own. */
    children: React.ReactNode;
    /** The transport bar, docked at the bottom; nothing is docked while it is absent. */
    transport?: React.ReactNode;
}

const inset = (side: "top" | "right" | "bottom" | "left") => `env(safe-area-inset-${side}, 0px)`;

/**
 * The app's frame (openspec responsive-layout-and-design-tokens, design Decisions 2 and 3): a grid as tall as the
 * dynamic viewport with the top bar, a content region that scrolls on its own, and the transport bar docked at the
 * bottom. The page itself never scrolls, so the bars stay put in every layout. The bars pad themselves out of the
 * notch and the home indicator; the content pads out of the side insets.
 */
export const AppShell: React.FC<AppShellProps> = ({ layout, top, children, transport }) => (
    <Box
        data-layout={layout}
        sx={{
            display: "grid",
            gridTemplateRows: "auto minmax(0, 1fr) auto",
            gridTemplateAreas: '"top" "main" "transport"',
            // 100vh first for browsers without dynamic viewport units.
            height: "100vh",
            "@supports (height: 100dvh)": { height: "100dvh" },
            backgroundColor: "background.default",
        }}
    >
        <Box
            component="header"
            sx={{
                gridArea: "top",
                minWidth: 0,
                paddingTop: inset("top"),
                paddingRight: inset("right"),
                paddingLeft: inset("left"),
                backgroundColor: "background.paper",
                // Dividers drawn inside the bars, so they add no height (phone landscape needs every pixel).
                boxShadow: (theme) => `inset 0 -1px 0 ${theme.palette.divider}`,
            }}
        >
            {top}
        </Box>
        <Box
            component="main"
            sx={{
                gridArea: "main",
                minWidth: 0,
                overflowY: "auto",
                overscrollBehavior: "contain",
                paddingRight: inset("right"),
                paddingLeft: inset("left"),
                // With no transport docked, the content's end must still clear the home indicator.
                paddingBottom: transport ? 0 : inset("bottom"),
            }}
        >
            {children}
        </Box>
        {transport && (
            <Box
                sx={{
                    gridArea: "transport",
                    minWidth: 0,
                    paddingRight: inset("right"),
                    paddingBottom: inset("bottom"),
                    paddingLeft: inset("left"),
                    backgroundColor: "background.paper",
                    boxShadow: (theme) => `inset 0 1px 0 ${theme.palette.divider}`,
                }}
            >
                <Box sx={{ maxWidth: 960, marginInline: "auto" }}>{transport}</Box>
            </Box>
        )}
    </Box>
);
