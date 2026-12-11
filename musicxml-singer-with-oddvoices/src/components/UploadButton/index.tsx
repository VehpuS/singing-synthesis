import React from "react";
import { Button, IconButton } from "@mui/material";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";

export interface UploadButtonProps {
    /** Called with the chosen file. */
    onFile: (file: File) => void;
    /** The button's text (default "Upload"). */
    label?: string;
    /** Icon only, named "Upload MusicXML" (phone portrait top bar once a score is loaded). */
    compact?: boolean;
    variant?: "contained" | "outlined" | "text";
    size?: "medium" | "large";
    /** Not ready for a score yet (the app is loading): the button is disabled and has no file input. */
    disabled?: boolean;
}

/**
 * Chooses a MusicXML file: a real button (keyboard focus, focus ring, a name) that opens the file chooser of a
 * hidden input. Loading the file is the caller's (`useSinger().loadFile`).
 */
export const UploadButton: React.FC<UploadButtonProps> = ({
    onFile,
    label = "Upload",
    compact = false,
    variant = "contained",
    size = "medium",
    disabled = false,
}) => {
    const input = React.useRef<HTMLInputElement>(null);
    const choose = () => input.current?.click();
    const fileInput = !disabled && (
        <input
            ref={input}
            type="file"
            hidden
            onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onFile(file);
                // Let the same file be chosen again (the input fires no change event otherwise).
                event.target.value = "";
            }}
        />
    );
    return compact ? (
        <>
            <IconButton aria-label="Upload MusicXML" color="primary" onClick={choose} disabled={disabled}>
                <CloudUploadIcon />
            </IconButton>
            {fileInput}
        </>
    ) : (
        <>
            <Button variant={variant} size={size} startIcon={<CloudUploadIcon />} onClick={choose} disabled={disabled}>
                {label}
            </Button>
            {fileInput}
        </>
    );
};
