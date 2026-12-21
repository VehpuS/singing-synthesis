import React from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";

import type { Layout } from "../layout/useLayout";
import { helpSectionId } from "./guide";
import { HelpContent } from "./HelpContent";

export interface HelpDialogProps {
    layout: Layout;
    open: boolean;
    /** The section to open at (a deep link, `#help-<id>`); the top when undefined. */
    section?: string;
    onClose: () => void;
}

const TITLE_ID = "help-dialog-title";

/**
 * The Help guide (openspec/changes/user-guide, Decision 1): full screen with Close at the top on phones, a paper
 * dialog with Close at the bottom on desktop. Focus goes to the title, or to the section a deep link names; MUI puts
 * it back on the control that opened the dialog when it closes.
 */
export const HelpDialog: React.FC<HelpDialogProps> = ({ layout, open, section, onClose }) => {
    const phone = layout !== "desktop";
    const titleRef = React.useRef<HTMLHeadingElement>(null);
    const focusStart = React.useCallback(() => {
        const heading = section ? document.getElementById(helpSectionId(section)) : null;
        if (heading) {
            heading.scrollIntoView?.({ block: "start" });
            heading.focus();
        } else {
            titleRef.current?.focus();
        }
    }, [section]);
    // A deep link to another section while the guide is open moves there too.
    React.useEffect(() => {
        if (open && section) focusStart();
    }, [open, section, focusStart]);

    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullScreen={phone}
            maxWidth="md"
            scroll="paper"
            aria-labelledby={TITLE_ID}
            TransitionProps={{ onEntered: focusStart }}
        >
            {/* The title row: the heading names the dialog, and Close sits beside it, not inside it, so the
                dialog's name is "Help" alone (a button inside the heading made it "Help Close"). */}
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                    paddingInlineEnd: phone ? 1 : 0,
                }}
            >
                <DialogTitle
                    id={TITLE_ID}
                    ref={titleRef}
                    tabIndex={-1}
                    sx={{ paddingBlock: phone ? 1.5 : undefined, "&:focus": { outline: "none" } }}
                >
                    Help
                </DialogTitle>
                {phone && (
                    <IconButton aria-label="Close" onClick={onClose}>
                        <CloseIcon />
                    </IconButton>
                )}
            </Box>
            <DialogContent dividers>
                <HelpContent />
            </DialogContent>
            {!phone && (
                <DialogActions>
                    <Button onClick={onClose}>Close</Button>
                </DialogActions>
            )}
        </Dialog>
    );
};
