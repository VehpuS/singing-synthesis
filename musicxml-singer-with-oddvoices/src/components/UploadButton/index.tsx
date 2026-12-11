import React from "react";
import { Button, styled } from "@mui/material";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";

import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { parseXmlText } from "../../musicXmlParsing/xmlHelpers";

const VisuallyHiddenInput = styled("input")({
    clip: "rect(0 0 0 0)",
    clipPath: "inset(50%)",
    height: 1,
    overflow: "hidden",
    position: "absolute",
    bottom: 0,
    left: 0,
    whiteSpace: "nowrap",
    width: 1,
});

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
}> = ({ isLoadingVoice, setOddVoiceOutputs, setRawFile, resetAudioOutputs, onUploadError }) => {
    const [, startTransition] = React.useTransition();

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

    return (
        <Button
            component="label"
            role={undefined}
            variant="contained"
            tabIndex={-1}
            startIcon={<CloudUploadIcon />}
            disabled={isLoadingVoice}
        >
            Upload file
            <VisuallyHiddenInput type="file" onChange={loadMusicXmlFile} />
        </Button>
    );
};
