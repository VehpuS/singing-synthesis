import React from "react";
import { Box, type Theme } from "@mui/material";

import type { Layout } from "../../layout/useLayout";

export interface AppShellProps {
    layout: Layout;
    /** The top bar. */
    top: React.ReactNode;
    /** Links rendered before the top bar, so the first Tab reaches them (`SkipLinks`). */
    skipLinks?: React.ReactNode;
    /** The part list (and, on phones, About); it scrolls on its own. */
    children: React.ReactNode;
    /** The score pane while the score is shown; it scrolls on its own. */
    score?: React.ReactNode;
    /** Phone landscape: the score takes the whole width and the part list is hidden (still mounted). */
    scoreExpanded?: boolean;
    /** The transport bar, docked at the bottom; nothing is docked while it is absent. */
    transport?: React.ReactNode;
}

const inset = (side: "top" | "right" | "bottom" | "left") => `env(safe-area-inset-${side}, 0px)`;

/** The desktop part list column (design Decision 2: 380–440 px). */
const PARTS_COLUMN = "clamp(380px, 30vw, 440px)";
/** The widest the middle row's content gets (spec: content no wider than 1440 px). */
const MAX_CONTENT_WIDTH = 1440;

/** Columns and areas of the middle row per arrangement (design Decision 2). */
const arrangement = (layout: Layout, withScore: boolean, scoreExpanded: boolean) => {
    if (!withScore || layout === "portrait") {
        return { columns: "minmax(0, 1fr)", areas: '"top" "parts" "transport"' };
    }
    if (layout === "landscape") {
        return scoreExpanded
            ? { columns: "minmax(0, 1fr)", areas: '"top" "score" "transport"' }
            : { columns: "minmax(0, 45fr) minmax(0, 55fr)", areas: '"top top" "parts score" "transport transport"' };
    }
    // Desktop: score and parts together no wider than 1440 px, centered between gutters on wider screens.
    return {
        columns: `minmax(0, 1fr) minmax(0, calc(${MAX_CONTENT_WIDTH}px - ${PARTS_COLUMN})) ${PARTS_COLUMN} minmax(0, 1fr)`,
        areas: '"top top top top" ". score parts ." "transport transport transport transport"',
    };
};

/**
 * The app's frame (openspec responsive-layout-and-design-tokens, design Decisions 2 and 3): a grid as tall as the
 * dynamic viewport with the top bar, the part list and the score in the middle, each scrolling on its own, and the
 * transport bar docked at the bottom. The page itself never scrolls. The bars pad themselves out of the notch and the
 * home indicator, the middle regions out of the side insets.
 *
 * Every region keeps its place in the tree in every layout, so turning the phone never remounts the parts (and their
 * drafts) or the score; only the grid placement changes. In phone portrait the score covers the top bar and the part
 * list, and the transport stays visible below it.
 */
export const AppShell: React.FC<AppShellProps> = ({
    layout,
    top,
    skipLinks,
    children,
    score,
    scoreExpanded = false,
    transport,
}) => {
    const withScore = score !== undefined && score !== null && score !== false;
    const { columns, areas } = arrangement(layout, withScore, scoreExpanded);
    const partsHidden = withScore && layout === "landscape" && scoreExpanded;
    const sideBySide = withScore && layout !== "portrait" && !scoreExpanded;

    const scoreSx =
        layout === "portrait"
            ? {
                  gridRow: "1 / 3",
                  gridColumn: "1 / -1",
                  zIndex: 2,
                  paddingTop: inset("top"),
                  paddingRight: inset("right"),
                  paddingLeft: inset("left"),
                  backgroundColor: "background.paper",
              }
            : {
                  gridArea: "score",
                  // The side the score shares with the part list has no inset to clear.
                  paddingRight: layout === "desktop" && sideBySide ? 0 : inset("right"),
                  paddingLeft: layout === "landscape" && sideBySide ? 0 : inset("left"),
                  boxShadow: (theme: Theme) =>
                      sideBySide
                          ? `inset ${layout === "landscape" ? 1 : -1}px 0 0 ${theme.palette.divider}`
                          : undefined,
              };

    return (
        <Box
            data-layout={layout}
            sx={{
                display: "grid",
                gridTemplateRows: "auto minmax(0, 1fr) auto",
                gridTemplateColumns: columns,
                gridTemplateAreas: areas,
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
                {skipLinks}
                {top}
            </Box>
            <Box
                component="main"
                sx={{
                    gridArea: "parts",
                    display: partsHidden ? "none" : undefined,
                    minWidth: 0,
                    minHeight: 0,
                    overflowY: "auto",
                    overscrollBehavior: "contain",
                    paddingRight: sideBySide && layout === "landscape" ? 0 : inset("right"),
                    paddingLeft: sideBySide && layout === "desktop" ? 0 : inset("left"),
                    // With no transport docked, the content's end must still clear the home indicator.
                    paddingBottom: transport ? 0 : inset("bottom"),
                }}
            >
                {children}
            </Box>
            {withScore && <Box sx={[{ minWidth: 0, minHeight: 0 }, scoreSx]}>{score}</Box>}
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
};
