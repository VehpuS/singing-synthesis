import React from "react";
import { Box, IconButton, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CloseFullscreenIcon from "@mui/icons-material/CloseFullscreen";
import OpenInFullIcon from "@mui/icons-material/OpenInFull";

import type { Layout } from "../../layout/useLayout";
import { colors, focusRingWidth } from "../../theme";

/**
 * Below this header content width (inside its padding) the title, the appearance control and the buttons do not fit
 * on one row: Expand and Close in phone landscape, Close alone in phone portrait.
 */
const narrowHeader = (layout: Layout) => (layout === "landscape" ? 330 : 280);

/** Shown to screen readers only. */
const visuallyHidden = {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
} as const;

export interface ScorePaneProps {
    layout: Layout;
    /** Phone landscape: the score takes the whole width (the part list is hidden, not closed). */
    expanded: boolean;
    onToggleExpanded: () => void;
    onClose: () => void;
    /** Extra controls in the header (the "Score appearance" control, task 4.4). */
    headerControls?: React.ReactNode;
    /** The score viewer. */
    children: React.ReactNode;
}

/**
 * The score's pane (design Decision 2). In phone portrait it is a dialog over everything but the transport, which
 * stays usable, so the dialog is not modal; it takes focus when it opens and Escape closes it. In phone landscape it
 * is a side pane with Expand and Close; on desktop it is the main column (shown and hidden from the top bar).
 * The element stays the same across layouts, so turning the phone never loads the score again.
 */
export const ScorePane: React.FC<ScorePaneProps> = ({
    layout,
    expanded,
    onToggleExpanded,
    onClose,
    headerControls,
    children,
}) => {
    const dialog = layout === "portrait";
    const closeRef = React.useRef<HTMLButtonElement>(null);
    // Opened as a dialog: move focus into it. Only when it opens, not when the phone turns while it is open.
    const openedAsDialog = React.useRef(dialog);
    React.useEffect(() => {
        if (openedAsDialog.current) closeRef.current?.focus();
    }, []);

    return (
        <Box
            role={dialog ? "dialog" : "region"}
            aria-modal={dialog ? false : undefined}
            aria-labelledby="score-pane-title"
            onKeyDown={(event) => {
                if (dialog && event.key === "Escape") {
                    event.stopPropagation();
                    onClose();
                }
            }}
            sx={{
                display: "grid",
                gridTemplateRows: "auto minmax(0, 1fr)",
                minHeight: 0,
                minWidth: 0,
                height: "100%",
                backgroundColor: "background.paper",
            }}
        >
            <Box
                sx={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 1,
                    minHeight: 48,
                    paddingBlock: 0.5,
                    paddingInline: 2,
                    boxShadow: (theme) => `inset 0 -1px 0 ${theme.palette.divider}`,
                    containerType: "inline-size",
                }}
            >
                <Typography
                    id="score-pane-title"
                    component="h2"
                    variant="subtitle1"
                    sx={{
                        fontWeight: 600,
                        // A narrow pane (iPhone SE landscape: about 280 px inside the padding) keeps its controls on
                        // one row by showing the title only to screen readers; it still names the pane.
                        [`@container (max-width: ${narrowHeader(layout) - 0.02}px)`]: visuallyHidden,
                    }}
                >
                    Score
                </Typography>
                <Box sx={{ flexGrow: 1 }} />
                {headerControls}
                {layout === "landscape" && (
                    <IconButton
                        aria-label="Expand score"
                        aria-pressed={expanded}
                        color={expanded ? "primary" : "default"}
                        onClick={onToggleExpanded}
                    >
                        {expanded ? <CloseFullscreenIcon /> : <OpenInFullIcon />}
                    </IconButton>
                )}
                {layout !== "desktop" && (
                    <IconButton ref={closeRef} aria-label="Close score" onClick={onClose}>
                        <CloseIcon />
                    </IconButton>
                )}
            </Box>
            {/* Focusable so keyboard users can scroll the score (WCAG 2.1.1); the ring sits inside the pane's edge. */}
            <Box
                data-score-scroll
                tabIndex={0}
                role="group"
                aria-label="Score pages"
                sx={(theme) => ({
                    overflow: "auto",
                    minHeight: 0,
                    "&:focus-visible": {
                        outline: `${focusRingWidth}px solid ${colors[theme.palette.mode].focusRing}`,
                        outlineOffset: -focusRingWidth,
                    },
                })}
            >
                {children}
            </Box>
        </Box>
    );
};
