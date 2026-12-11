import React from "react";
import { Button, IconButton } from "@mui/material";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";

import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";

export const UploadButton: React.FC<{
    /** Optional: scores can be uploaded while voices load; synthesis waits for them. */
    isLoadingVoice?: boolean;
    setOddVoiceOutputs: React.Dispatch<
        React.SetStateAction<ReturnType<typeof createSplitOddVoiceJsonInputsFromMusicXml>>
    >;
    setRawFile: React.Dispatch<React.SetStateAction<string>>;
    resetAudioOutputs: () => void;
    /** Called with a message when the file can't be used (the current score is kept), and with null on success. */
    onUploadError?: (message: string | null) => void;
    /** The button's text (default "Upload"). */
    label?: string;
    /** Icon only, named "Upload MusicXML" (phone portrait top bar once a score is loaded). */
    compact?: boolean;
    variant?: "contained" | "outlined" | "text";
}> = ({
    isLoadingVoice,
    setOddVoiceOutputs,
    setRawFile,
    resetAudioOutputs,
    onUploadError,
    label = "Upload",
    compact = false,
    variant = "contained",
}) => {
    const [, startTransition] = React.useTransition();
    const input = React.useRef<HTMLInputElement>(null);
    const choose = () => input.current?.click();

    const loadMusicXmlFile: React.ChangeEventHandler<HTMLInputElement> = React.useCallback(
        (e) => {
            const file = e?.target?.files?.[0];
            if (!file) {
                return;
            }
            const reader = new FileReader();
            reader.onload = (e) => {
                if (!e?.target?.result) {
                    return;
                }
                const rawText = e.target.result as string;
                let newOddVoiceOutputs: ReturnType<typeof createSplitOddVoiceJsonInputsFromMusicXml>;
                try {
                    newOddVoiceOutputs = createSplitOddVoiceJsonInputsFromMusicXml(parseXmlText(rawText));
                } catch (error) {
                    // Not a score we can read: keep the current one and tell the user.
                    console.warn(`Could not convert ${file.name}`, error);
                    onUploadError?.(`“${file.name}” is not a MusicXML score this app can read.`);
                    return;
                }
                if (newOddVoiceOutputs.length === 0) {
                    onUploadError?.(`“${file.name}” has no parts to sing.`);
                    return;
                }
                onUploadError?.(null);
                // Clear first so the previous score's parts unmount, then show the new score.
                resetAudioOutputs();
                setOddVoiceOutputs([]);
                setRawFile("");
                startTransition(() => {
                    setOddVoiceOutputs(newOddVoiceOutputs);
                    setRawFile(rawText);
                });
            };
            reader.readAsText(file);
            // Let the same file be chosen again (the input fires no change event otherwise).
            e.target.value = "";
        },
        [onUploadError, resetAudioOutputs, setOddVoiceOutputs, setRawFile, startTransition]
    );

    // A real button (keyboard focus, focus ring, a name) that opens the file chooser of a hidden input.
    const fileInput = <input ref={input} type="file" hidden onChange={loadMusicXmlFile} />;
    return compact ? (
        <>
            <IconButton aria-label="Upload MusicXML" color="primary" onClick={choose} disabled={isLoadingVoice}>
                <CloudUploadIcon />
            </IconButton>
            {fileInput}
        </>
    ) : (
        <>
            <Button variant={variant} startIcon={<CloudUploadIcon />} onClick={choose} disabled={isLoadingVoice}>
                {label}
            </Button>
            {fileInput}
        </>
    );
};
