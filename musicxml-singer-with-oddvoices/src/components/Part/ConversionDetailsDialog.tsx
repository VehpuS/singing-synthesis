import React from "react";
import {
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Snackbar,
    Typography,
    useTheme,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { JsonView, collapseAllNested, darkStyles, defaultStyles } from "react-json-view-lite";
import useClipboard from "react-use-clipboard";

import { useLayout } from "../../layout/useLayout";

export interface ConversionDetailsDialogProps {
    open: boolean;
    partLabel: string;
    /** The oddvoices events the part is sung from. */
    events: unknown;
    /** The part's Sinsy input (uscore text), if it has one. */
    sinsyInput?: string;
    /** What the MusicXML conversion read for the part, if available. */
    debugInfo?: object;
    onClose: () => void;
    /** Where focus goes when the dialog has closed: the menu button that opened it. */
    returnFocusTo?: React.RefObject<HTMLElement>;
}

const DetailsSection: React.FC<{
    title: string;
    copyName: string;
    /** Shown as a collapsible JSON tree and copied as JSON. */
    data?: unknown;
    /** Shown and copied as it is, instead of data. */
    text?: string;
    onCopied: (what: string) => void;
}> = ({ title, copyName, data, text, onCopied }) => {
    const jsonStyle = useTheme().palette.mode === "dark" ? darkStyles : defaultStyles;
    const [, copy] = useClipboard(text ?? JSON.stringify(data, null, 2));
    return (
        <Box component="section" sx={{ display: "grid", gap: 1 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Typography variant="subtitle1" component="h3" sx={{ flexGrow: 1 }}>
                    {title}
                </Typography>
                <Button
                    startIcon={<ContentCopyIcon />}
                    aria-label={copyName}
                    onClick={() => {
                        copy();
                        onCopied(title);
                    }}
                >
                    Copy
                </Button>
            </Box>
            {text !== undefined ? (
                // Wrapped rather than scrolled sideways: the lines are short, and the dialog already scrolls.
                <Typography
                    component="pre"
                    variant="body2"
                    sx={{ m: 0, fontFamily: "monospace", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                >
                    {text}
                </Typography>
            ) : (
                <Box sx={{ overflowX: "auto" }}>
                    <JsonView
                        data={data as object}
                        style={jsonStyle}
                        shouldExpandNode={collapseAllNested}
                        aria-label={title}
                    />
                </Box>
            )}
        </Box>
    );
};

/**
 * A part's conversion details (`part-cards` "Conversion details are available but out of the way"): the oddvoices
 * events, the Sinsy input (sinsy-wasm-engine 3.2) and the debug information, each with a Copy action confirmed by a
 * status message.
 */
export const ConversionDetailsDialog: React.FC<ConversionDetailsDialogProps> = ({
    open,
    partLabel,
    events,
    sinsyInput,
    debugInfo,
    onClose,
    returnFocusTo,
}) => {
    const fullScreen = useLayout() === "portrait";
    const titleId = React.useId();
    const [copied, setCopied] = React.useState<string | null>(null);
    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullScreen={fullScreen}
            fullWidth
            maxWidth="md"
            scroll="paper"
            aria-labelledby={titleId}
            disableRestoreFocus
            TransitionProps={{ onExited: () => returnFocusTo?.current?.focus() }}
        >
            <DialogTitle id={titleId}>Conversion details: {partLabel}</DialogTitle>
            <DialogContent dividers sx={{ display: "grid", gap: 3 }}>
                <DetailsSection title="Events" copyName="Copy events" data={events} onCopied={setCopied} />
                {sinsyInput && (
                    <DetailsSection
                        title="Sinsy input"
                        copyName="Copy Sinsy input"
                        text={sinsyInput}
                        onCopied={setCopied}
                    />
                )}
                {debugInfo && (
                    <DetailsSection
                        title="Debug information"
                        copyName="Copy debug information"
                        data={debugInfo}
                        onCopied={setCopied}
                    />
                )}
            </DialogContent>
            <DialogActions>
                <Button variant="contained" onClick={onClose}>
                    Close
                </Button>
            </DialogActions>
            {/* Inside the dialog: the rest of the page is hidden from screen readers while it is open. */}
            <Snackbar
                open={!!copied}
                autoHideDuration={3000}
                onClose={() => setCopied(null)}
                message={`${copied ?? ""} of ${partLabel} copied`}
                ContentProps={{ role: "status" }}
            />
        </Dialog>
    );
};
