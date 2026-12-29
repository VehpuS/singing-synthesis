import React from "react";
import { Box, Button, ListItemText, Menu, MenuItem, Typography } from "@mui/material";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";

import type { Layout } from "../../layout/useLayout";
import { LANGUAGE_DEMOS, titleLang, type SampleScore } from "../../samples";

export interface EmptyStateProps {
    layout: Layout;
    /** The primary "Upload MusicXML" button. */
    upload: React.ReactNode;
    onTrySample: () => void;
    /** Loads one of the language demos (openspec/changes/language-demo-samples). */
    onTryLanguageDemo: (demo: SampleScore) => void;
    /** Opens the Help guide at its start (openspec/changes/user-guide, Decision 1). */
    onOpenHelp: () => void;
    /** Whether the app can take a score yet ("Try a sample" waits like Upload does). */
    disabled?: boolean;
}

const LANGUAGE_MENU_ID = "language-demo-menu";

/** "Try a language demo": a menu of short melodies, one per language, sung by whichever voice the part has. */
const LanguageDemoMenu: React.FC<{ onChoose: (demo: SampleScore) => void; disabled: boolean }> = ({
    onChoose,
    disabled,
}) => {
    const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
    const open = !!anchor;
    return (
        <>
            <Button
                variant="text"
                size="large"
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={open ? LANGUAGE_MENU_ID : undefined}
                endIcon={<ArrowDropDownIcon />}
                onClick={(event) => setAnchor(event.currentTarget)}
            >
                Try a language demo
            </Button>
            <Menu
                id={LANGUAGE_MENU_ID}
                anchorEl={anchor}
                open={open}
                onClose={() => setAnchor(null)}
                MenuListProps={{ "aria-label": "Language demos" }}
                slotProps={{ paper: { sx: { minWidth: 240 } } }}
            >
                {LANGUAGE_DEMOS.map((demo) => (
                    <MenuItem
                        key={demo.file}
                        onClick={() => {
                            setAnchor(null);
                            onChoose(demo);
                        }}
                    >
                        <ListItemText
                            primary={demo.label}
                            secondary={
                                demo.title && (
                                    <span lang={titleLang(demo)} dir={demo.dir ?? "ltr"}>
                                        {demo.title}
                                    </span>
                                )
                            }
                        />
                    </MenuItem>
                ))}
            </Menu>
        </>
    );
};

/**
 * What a first visit sees (spec: Empty state leads to upload): what the app does, what a MusicXML file is, that
 * UTAU and OpenUtau songs open too, one primary Upload, a sample score to try, and short demos in other
 * languages. Last, a line about paid voices that pay their singers, whose link opens the guide there (useHelpLink).
 * On desktop the box also says a file can be dropped anywhere.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
    layout,
    upload,
    onTrySample,
    onTryLanguageDemo,
    onOpenHelp,
    disabled = false,
}) => (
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
            MusicXML is the score format MuseScore, Sibelius, Finale and Dorico export (File → Export → MusicXML). Songs
            from UTAU and OpenUtau (.ust, .ustx) open too.
        </Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 1.5, marginBlockStart: 1 }}>
            {upload}
            <Button variant="text" size="large" onClick={onTrySample} disabled={disabled}>
                Try a sample score
            </Button>
            <LanguageDemoMenu onChoose={onTryLanguageDemo} disabled={disabled} />
        </Box>
        {layout === "desktop" && (
            <Typography color="text.secondary" variant="body2">
                or drop a file (.musicxml, .mxl, .ust or .ustx) anywhere on this window
            </Typography>
        )}
        <Button variant="text" onClick={onOpenHelp}>
            How it works
        </Button>
        <Typography variant="body2">
            Some paid voices sound better and pay their singers. <a href="#help-singers">Support human artists</a>
        </Typography>
    </Box>
);
