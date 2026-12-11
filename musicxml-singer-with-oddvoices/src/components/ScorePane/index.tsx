import React from "react";
import { Box, IconButton, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CloseFullscreenIcon from "@mui/icons-material/CloseFullscreen";
import OpenInFullIcon from "@mui/icons-material/OpenInFull";

import type { Layout } from "../../layout/useLayout";
import { colors, focusRingWidth } from "../../theme";

/** Shown to screen readers only. */
const visuallyHidden = {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
} as const;

/**
 * Whether the header's title fits on one row with its controls. Font-independent: the header never wraps, and while the
 * title is shown its row's width (first to last item, plus padding) is measured; the title is hidden once that is
 * wider than the header, and shown again when the header is at least that wide.
 */
const useTitleFits = (
    header: React.RefObject<HTMLElement>,
    title: React.RefObject<HTMLElement>,
    layout: Layout
): boolean => {
    const [fits, setFits] = React.useState(true);
    const needed = React.useRef(0);
    React.useLayoutEffect(() => {
        const row = header.current;
        if (!row || typeof ResizeObserver === "undefined") return;
        // A layout change brings other buttons: measure afresh with the title shown.
        needed.current = 0;
        const check = () => {
            if ((title.current?.getBoundingClientRect().width ?? 0) > 1) {
                const boxes = [...row.children]
                    .map((child) => child.getBoundingClientRect())
                    .filter((box) => box.width > 0);
                const style = getComputedStyle(row);
                const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
                needed.current =
                    Math.max(...boxes.map((box) => box.right)) - Math.min(...boxes.map((box) => box.left)) + padding;
            }
            setFits(row.clientWidth + 0.5 >= needed.current);
        };
        check();
        const observer = new ResizeObserver(check);
        observer.observe(row);
        if (title.current) observer.observe(title.current);
        return () => observer.disconnect();
    }, [header, title, layout]);
    return fits;
};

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
    const headerRef = React.useRef<HTMLDivElement>(null);
    const titleRef = React.useRef<HTMLHeadingElement>(null);
    const titleFits = useTitleFits(headerRef, titleRef, layout);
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
                // The header's one row must not widen the pane; it measures itself instead (useTitleFits).
                gridTemplateColumns: "minmax(0, 1fr)",
                minHeight: 0,
                minWidth: 0,
                height: "100%",
                backgroundColor: "background.paper",
            }}
        >
            <Box
                ref={headerRef}
                sx={{
                    display: "flex",
                    flexWrap: "nowrap",
                    alignItems: "center",
                    gap: 1,
                    minHeight: 48,
                    paddingBlock: 0.5,
                    paddingInline: 2,
                    boxShadow: (theme) => `inset 0 -1px 0 ${theme.palette.divider}`,
                }}
            >
                {/* A narrow pane (iPhone SE landscape) keeps its controls on one row by showing the title only to
                    screen readers; it still names the pane. */}
                <Typography
                    ref={titleRef}
                    id="score-pane-title"
                    component="h2"
                    variant="subtitle1"
                    sx={[{ fontWeight: 600, whiteSpace: "nowrap" }, !titleFits && visuallyHidden]}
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
