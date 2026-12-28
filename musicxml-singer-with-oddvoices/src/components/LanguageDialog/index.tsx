import React from "react";
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    List,
    ListItem,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    TextField,
    Typography,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";

import { useLayout } from "../../layout/useLayout";
import { filterLanguages } from "./languageNames";

export interface LanguageDialogProps {
    open: boolean;
    /** The dialog's title: what the language is for. */
    title: string;
    /** The language chosen now, if there is one. */
    value?: string;
    onChoose: (language: string) => void;
    onClose: () => void;
    /** Where focus goes when the dialog has closed: the control that opened it. */
    returnFocusTo?: React.RefObject<HTMLElement>;
}

/**
 * Picks one of the languages lyrics can be sung in (sinsy-languages 5.2): a search field over every language Sinsy has, by
 * name, with the current one marked. Choosing one closes the dialog. Fills the screen in phone portrait, like the
 * lyrics dialog.
 */
export const LanguageDialog: React.FC<LanguageDialogProps> = ({
    open,
    title,
    value,
    onChoose,
    onClose,
    returnFocusTo,
}) => {
    const fullScreen = useLayout() === "portrait";
    const [search, setSearch] = React.useState("");
    const titleId = React.useId();
    const listId = React.useId();
    const fieldRef = React.useRef<HTMLInputElement>(null);
    React.useEffect(() => {
        if (open) setSearch("");
    }, [open]);
    const choices = filterLanguages(search);

    const choice = (language: string, name: string) => {
        const current = language === value;
        return (
            // Each choice in its own list item: a list holds only items (axe's "list" rule).
            <ListItem key={language} disablePadding>
                <ListItemButton
                    aria-current={current || undefined}
                    onClick={() => onChoose(language)}
                    sx={{ minHeight: 44 }}
                >
                    <ListItemIcon sx={{ minWidth: 36 }}>{current && <CheckIcon fontSize="small" />}</ListItemIcon>
                    <ListItemText primary={name} />
                </ListItemButton>
            </ListItem>
        );
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullScreen={fullScreen}
            fullWidth
            maxWidth="xs"
            aria-labelledby={titleId}
            disableRestoreFocus
            TransitionProps={{
                onEntered: () => fieldRef.current?.focus(),
                onExited: () => returnFocusTo?.current?.focus(),
            }}
        >
            <DialogTitle id={titleId}>{title}</DialogTitle>
            <DialogContent dividers sx={{ paddingBlockStart: 1 }}>
                <TextField
                    label="Search languages"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    fullWidth
                    margin="dense"
                    inputRef={fieldRef}
                    inputProps={{ "aria-controls": listId }}
                />
                <List id={listId} aria-label="Languages" sx={{ minHeight: 240 }}>
                    {choices.map(({ language, name }) => choice(language, name))}
                </List>
                {choices.length === 0 && (
                    <Typography role="status" color="text.secondary" sx={{ paddingInline: 2 }}>
                        No language matches &ldquo;{search.trim()}&rdquo;.
                    </Typography>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>Cancel</Button>
            </DialogActions>
        </Dialog>
    );
};
