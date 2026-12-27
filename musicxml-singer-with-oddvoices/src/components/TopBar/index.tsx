import React from "react";
import { Box, Button, IconButton, Menu, MenuItem, Typography } from "@mui/material";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import MusicNoteIcon from "@mui/icons-material/MusicNote";

import { APP_NAME } from "../../appName";
import type { Layout } from "../../layout/useLayout";

export interface TopBarProps {
    layout: Layout;
    /** The status area: its line goes in the grid area "status", its error in "alert" (see `StatusArea`). */
    status: React.ReactNode;
    /** Whether a score is loaded: the Score toggle only appears then. */
    hasScore: boolean;
    scoreOpen: boolean;
    onToggleScore: () => void;
    /** Gets focus back when the score pane closes. */
    scoreToggleRef?: React.Ref<HTMLButtonElement>;
    /** The Upload button; `compact` asks for the icon-only form. */
    upload: (compact: boolean) => React.ReactNode;
    /** Desktop only: opens About from the "More" menu (on phones, About is below the part list). */
    onOpenAbout: () => void;
    /** Opens the Help guide (openspec/changes/user-guide, Decision 1), on every layout. */
    onOpenHelp: () => void;
}

/** Bar heights per layout (design Decision 2). */
const TOP_BAR_HEIGHT: Record<Layout, number> = { portrait: 56, landscape: 48, desktop: 64 };

/**
 * The top bar (design Decision 2): title, status, the Score toggle, Help (user-guide, Decision 1: an icon on phones,
 * text on desktop), Upload and, on desktop, a "More" menu with About. A status error gets a row of its own below. Phone
 * portrait has icon-only actions once a score is loaded, and the status under the title, so the app's whole name fits
 * (open-musescore-files, Decision 8).
 */
export const TopBar: React.FC<TopBarProps> = ({
    layout,
    status,
    hasScore,
    scoreOpen,
    onToggleScore,
    scoreToggleRef,
    upload,
    onOpenAbout,
    onOpenHelp,
}) => {
    const narrow = layout === "portrait";
    const [menuAnchor, setMenuAnchor] = React.useState<HTMLElement | null>(null);

    return (
        <Box
            sx={{
                display: "grid",
                // The status gives way first (ellipsis), then the title, so the bar never overflows a 320 px screen.
                ...(narrow
                    ? {
                          // The title sits on the bar's middle line and the status hangs from it; larger text grows the bar.
                          gridTemplateColumns: "minmax(0, 1fr) auto",
                          gridTemplateAreas: '"title actions" "status actions" "alert alert"',
                          gridTemplateRows: `repeat(2, minmax(${TOP_BAR_HEIGHT[layout] / 2}px, auto)) auto`,
                          "& > h1": { alignSelf: "end" },
                          "& > [role=status]": { alignSelf: "start" },
                      }
                    : {
                          gridTemplateColumns: "minmax(0, max-content) minmax(0, 1fr) auto",
                          gridTemplateAreas: '"title status actions" "alert alert alert"',
                          gridTemplateRows: `${TOP_BAR_HEIGHT[layout]}px auto`,
                      }),
                alignItems: "center",
                columnGap: narrow ? 0.5 : 2,
                paddingInline: narrow ? 1.5 : 2,
                "& .MuiAlert-root": { marginBlockEnd: 1 },
            }}
        >
            <Typography
                component="h1"
                variant="h6"
                noWrap={!narrow}
                sx={{ gridArea: "title", fontSize: "1.125rem", ...(narrow && { lineHeight: 1.25 }) }}
            >
                {APP_NAME}
            </Typography>
            {status}
            {/* The icon buttons' own padding keeps them apart on a phone, where the name needs the room in wide fonts. */}
            <Box sx={{ gridArea: "actions", display: "flex", alignItems: "center", gap: narrow ? 0 : 1 }}>
                {hasScore &&
                    (narrow ? (
                        <IconButton
                            ref={scoreToggleRef}
                            aria-label="Score"
                            aria-pressed={scoreOpen}
                            color={scoreOpen ? "primary" : "default"}
                            onClick={onToggleScore}
                        >
                            <MusicNoteIcon />
                        </IconButton>
                    ) : (
                        <Button
                            ref={scoreToggleRef}
                            variant={scoreOpen ? "contained" : "outlined"}
                            aria-pressed={scoreOpen}
                            startIcon={<MusicNoteIcon />}
                            onClick={onToggleScore}
                        >
                            Score
                        </Button>
                    ))}
                {layout === "desktop" ? (
                    <Button variant="text" startIcon={<HelpOutlineIcon />} onClick={onOpenHelp}>
                        Help
                    </Button>
                ) : (
                    <IconButton aria-label="Help" onClick={onOpenHelp}>
                        <HelpOutlineIcon />
                    </IconButton>
                )}
                {upload(narrow && hasScore)}
                {layout === "desktop" && (
                    <>
                        <IconButton
                            aria-label="More"
                            aria-haspopup="menu"
                            aria-expanded={!!menuAnchor}
                            onClick={(event) => setMenuAnchor(event.currentTarget)}
                        >
                            <MoreHorizIcon />
                        </IconButton>
                        <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
                            <MenuItem
                                onClick={() => {
                                    setMenuAnchor(null);
                                    onOpenAbout();
                                }}
                            >
                                About
                            </MenuItem>
                        </Menu>
                    </>
                )}
            </Box>
        </Box>
    );
};
