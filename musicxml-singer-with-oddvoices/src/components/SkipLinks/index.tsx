import React from "react";
import { Box, Link } from "@mui/material";

import { minTarget } from "../../theme";

export interface SkipLinkTarget {
    /** The link's text, e.g. "Skip to parts". */
    label: string;
    /** The element that receives focus; skipped when it is missing. */
    target: () => HTMLElement | null;
}

/** Hidden until focused, then shown over the top-left corner of the page. */
const hiddenUntilFocused = {
    position: "fixed",
    top: `calc(env(safe-area-inset-top, 0px) + 8px)`,
    left: `calc(env(safe-area-inset-left, 0px) + 8px)`,
    display: "inline-flex",
    alignItems: "center",
    minHeight: minTarget,
    paddingInline: 2,
    borderRadius: 1,
    backgroundColor: "background.paper",
    boxShadow: 4,
    fontWeight: 600,
    "&:not(:focus)": {
        width: "1px",
        height: "1px",
        minHeight: 0,
        padding: 0,
        overflow: "hidden",
        clipPath: "inset(50%)",
        whiteSpace: "nowrap",
    },
} as const;

/**
 * Links that let keyboard users jump past the top bar (openspec accessible-part-mixer-controls, `ui-accessibility`
 * "Skip to parts"). Rendered first in the page so the first Tab reaches them. Activating one moves focus to its target
 * rather than following a fragment, which Safari does not move focus for.
 */
export const SkipLinks: React.FC<{ links: SkipLinkTarget[] }> = ({ links }) => (
    <Box component="nav" aria-label="Skip links">
        {links.map(({ label, target }) => (
            <Link
                key={label}
                href="#"
                underline="always"
                sx={[hiddenUntilFocused, { zIndex: (theme) => theme.zIndex.tooltip + 1 }]}
                onClick={(event: React.MouseEvent) => {
                    event.preventDefault();
                    const element = target();
                    if (!element) return;
                    element.focus();
                    // Not in every environment (jsdom).
                    element.scrollIntoView?.({ block: "nearest" });
                }}
            >
                {label}
            </Link>
        ))}
    </Box>
);
