import React from "react";
import { Divider, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Snackbar } from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import EditIcon from "@mui/icons-material/Edit";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import TranslateIcon from "@mui/icons-material/Translate";
import useClipboard from "react-use-clipboard";

import type { SplitParams } from "../../oddVoiceJSON";
import type { OddVoiceJSON } from "../../oddVoiceJSON/oddVoiceHelpers";
import { partFileName } from "./partFileName";
import { useObjectUrl } from "./useObjectUrl";

export interface PartMenuProps {
    /** The part's full label, for the button's name "More actions for <label>". */
    partLabel: string;
    output: OddVoiceJSON;
    splitParams: SplitParams;
    audioOutput?: Uint8Array;
    /** The part's audio is ready (not generating, failed or regenerating): downloads and copy are available. */
    ready: boolean;
    onEditLyrics: () => void;
    onShowDetails: () => void;
    /** Set while Sinsy sings the part: its lyrics language, shown under "Lyrics language", which opens the picker. */
    lyricsLanguageLabel?: string;
    onChangeLanguage?: () => void;
    /** The menu button, for dialogs opened from the menu to return focus to. */
    buttonRef?: React.Ref<HTMLButtonElement>;
}

/**
 * A part's "More actions" menu (design Decision 3, approved order): Edit lyrics, and Lyrics language while Sinsy sings
 * the part (sinsy-languages 5.2) | Download audio (.wav), Download JSON, Copy lyrics | Show conversion details. Downloads and copy are unavailable until the part is ready.
 */
export const PartMenu: React.FC<PartMenuProps> = ({
    partLabel,
    output,
    splitParams,
    audioOutput,
    ready,
    onEditLyrics,
    onShowDetails,
    lyricsLanguageLabel,
    onChangeLanguage,
    buttonRef,
}) => {
    const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
    const open = !!anchor;
    const menuId = React.useId();
    const close = () => setAnchor(null);
    const audioUrl = useObjectUrl(audioOutput, "audio/wav");
    const jsonUrl = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(output, null, 2))}`;
    const [, copyLyrics] = useClipboard(output.lyrics);
    const [copied, setCopied] = React.useState(false);

    const download = (label: string, href: string | undefined, fileName: string) => (
        <MenuItem
            component="a"
            href={ready ? href : undefined}
            download={fileName}
            disabled={!ready || !href}
            onClick={close}
        >
            <ListItemIcon>
                <DownloadIcon />
            </ListItemIcon>
            <ListItemText>{label}</ListItemText>
        </MenuItem>
    );

    return (
        <>
            <IconButton
                ref={buttonRef}
                aria-label={`More actions for ${partLabel}`}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={open ? menuId : undefined}
                onClick={(event) => setAnchor(event.currentTarget)}
                sx={{ flex: "none" }}
            >
                <MoreVertIcon />
            </IconButton>
            <Menu
                id={menuId}
                anchorEl={anchor}
                open={open}
                onClose={close}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                transformOrigin={{ vertical: "top", horizontal: "right" }}
                MenuListProps={{ "aria-label": `More actions for ${partLabel}` }}
                slotProps={{ paper: { sx: { minWidth: 240 } } }}
            >
                <MenuItem
                    onClick={() => {
                        close();
                        onEditLyrics();
                    }}
                >
                    <ListItemIcon>
                        <EditIcon />
                    </ListItemIcon>
                    <ListItemText>Edit lyrics</ListItemText>
                </MenuItem>
                {lyricsLanguageLabel && onChangeLanguage && (
                    <MenuItem
                        onClick={() => {
                            close();
                            onChangeLanguage();
                        }}
                    >
                        <ListItemIcon>
                            <TranslateIcon />
                        </ListItemIcon>
                        <ListItemText primary="Lyrics language" secondary={lyricsLanguageLabel} />
                    </MenuItem>
                )}
                <Divider />
                {download("Download audio (.wav)", audioUrl, partFileName(splitParams, "wav"))}
                {download("Download JSON", jsonUrl, partFileName(splitParams, "json"))}
                <MenuItem
                    disabled={!ready}
                    onClick={() => {
                        close();
                        copyLyrics();
                        setCopied(true);
                    }}
                >
                    <ListItemIcon>
                        <ContentCopyIcon />
                    </ListItemIcon>
                    <ListItemText>Copy lyrics</ListItemText>
                </MenuItem>
                <Divider />
                <MenuItem
                    onClick={() => {
                        close();
                        onShowDetails();
                    }}
                >
                    <ListItemIcon>
                        <InfoOutlinedIcon />
                    </ListItemIcon>
                    <ListItemText>Show conversion details</ListItemText>
                </MenuItem>
            </Menu>
            <Snackbar
                open={copied}
                autoHideDuration={3000}
                onClose={() => setCopied(false)}
                message={`Lyrics of ${partLabel} copied`}
                // Announced politely, without taking focus (spec: Copy confirms with a status message).
                ContentProps={{ role: "status" }}
            />
        </>
    );
};
