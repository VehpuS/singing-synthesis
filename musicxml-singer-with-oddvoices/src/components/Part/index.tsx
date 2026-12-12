import React from "react";
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Alert,
    Box,
    Button,
    Grid,
    Typography,
    useTheme,
} from "@mui/material";
import { JsonView, collapseAllNested, darkStyles, defaultStyles } from "react-json-view-lite";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

import { PartCurrentLyric } from "./PartCurrentLyric";
import { PartToggles, PartVolume } from "./PartMixer";
import { useLayout } from "../../layout/useLayout";
import { PartHeader } from "./PartHeader";
import { partLabels } from "./partLabels";
import { partStatus } from "./partStatus";
import { usePartMix } from "../../playback/usePartMix";
import { SplitParams, createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { OddVoiceJSON } from "../../oddVoiceJSON/oddVoiceHelpers";
import { Voice } from "../../oddvoices/oddvoicesUtils";
import { MusicXmlLyricsEvent } from "../../musicXmlParsing/types";
import { CopyIconButton } from "../CopyIconButton";
import { VoiceSelect } from "./VoiceSelect";
import { PartDownloads } from "./PartDownloads";
import { PartLyrics } from "./PartLyrics";
import type { PartGenerationError } from "../App/useGenerateAudio";
import { generationErrorText } from "./generationErrorText";
import { partSectionId } from "./partSectionId";
import { colors, focusRingOffset, focusRingWidth, radii } from "../../theme";

const rowSx = { display: "flex", alignItems: "center", gap: 1 } as const;

export interface PartProps {
    output: OddVoiceJSON;
    splitParams: SplitParams;
    /** The score gives this part no words, so it is sung on "ah". */
    hasNoLyrics?: boolean;
    audioOutput?: Uint8Array;
    /** Set when the part's latest generation failed; its previous audio, if any, is kept. */
    generationError?: PartGenerationError;
    /** The part has audio and new audio is being made for it (lyrics edited or voice changed). */
    regenerating?: boolean;
    /** Requests the failed audio again (the error's Retry). */
    onRetry?: () => void;
    splitIndex: number;
    lyricsEvents: MusicXmlLyricsEvent[];
    debugInfo?: object;
    customVoiceForPart?: Voice;
    setCustomVoicePerPart: React.Dispatch<React.SetStateAction<Array<Voice | undefined>>>;
    setOddVoiceOutputs: React.Dispatch<
        React.SetStateAction<ReturnType<typeof createSplitOddVoiceJsonInputsFromMusicXml>>
    >;
}

export const Part: React.FC<PartProps> = ({
    customVoiceForPart,
    output,
    splitParams,
    hasNoLyrics,
    audioOutput,
    generationError,
    regenerating,
    onRetry,
    splitIndex,
    debugInfo,
    lyricsEvents,
    setCustomVoicePerPart,
    setOddVoiceOutputs,
}) => {
    const jsonStyle = useTheme().palette.mode === "dark" ? darkStyles : defaultStyles;
    const labels = partLabels(splitParams);
    const partLabel = labels.label;
    const { mix, anySoloed } = usePartMix(splitIndex);
    const status = partStatus({ hasAudio: !!audioOutput, regenerating, failed: !!generationError, mix, anySoloed });
    const headingId = `${partSectionId(splitIndex)}-heading`;
    const portrait = useLayout() === "portrait";
    // Present but unavailable until the part has audio (spec: Generating part).
    const mixerProps = { splitIndex, partLabel, disabled: !audioOutput };
    const voiceSelect = (
        <VoiceSelect
            customVoiceForPart={customVoiceForPart}
            splitIndex={splitIndex}
            partLabel={partLabel}
            disabled={status.state === "generating"}
            setCustomVoicePerPart={setCustomVoicePerPart}
        />
    );
    return (
        <Grid
            item
            container
            direction="column"
            component="section"
            id={partSectionId(splitIndex)}
            // The full label, not the heading alone: split parts share a heading ("Soprano").
            aria-label={partLabel}
            // The target of "Skip to parts"; not a Tab stop of its own.
            tabIndex={-1}
            sx={(theme) => ({
                gap: 0.75,
                paddingBlock: 1.25,
                paddingInline: 1.5,
                borderRadius: `${radii.md}px`,
                backgroundColor: "background.paper",
                boxShadow: theme.shadows[1],
                "&:focus": { outline: "none" },
                "&:focus-visible": {
                    outline: `${focusRingWidth}px solid ${colors[theme.palette.mode].focusRing}`,
                    outlineOffset: focusRingOffset,
                },
            })}
        >
            <PartHeader labels={labels} status={status} headingId={headingId} />
            <Box data-part-mixer sx={{ display: "grid", gap: 0.75 }}>
                {portrait ? (
                    <>
                        <Box sx={rowSx}>
                            <PartToggles {...mixerProps} />
                            <Box sx={{ flexGrow: 1 }} />
                            {voiceSelect}
                        </Box>
                        <Box sx={rowSx}>
                            <PartVolume {...mixerProps} />
                        </Box>
                    </>
                ) : (
                    <Box sx={rowSx}>
                        <PartToggles {...mixerProps} compact />
                        <PartVolume {...mixerProps} />
                        {voiceSelect}
                    </Box>
                )}
            </Box>
            {status.state === "generating" && (
                <Typography variant="body2" color="text.secondary">
                    Generating audio…
                </Typography>
            )}
            {generationError && (
                <Alert
                    severity="error"
                    action={
                        onRetry && (
                            <Button color="inherit" aria-label={`Retry ${partLabel}`} onClick={onRetry}>
                                Retry
                            </Button>
                        )
                    }
                >
                    {generationErrorText(generationError)}
                </Alert>
            )}
            {audioOutput && (
                // Its height is kept while stopped, so the card does not jump when playback starts.
                <Box sx={{ minHeight: 24 }}>
                    <PartCurrentLyric lyricsEvents={lyricsEvents} />
                </Box>
            )}
            {hasNoLyrics && (
                <Typography variant="body2" color="text.secondary">
                    This part has no lyrics in the score, so it is sung on &ldquo;ah&rdquo;.
                </Typography>
            )}
            {audioOutput && (
                <Grid item container direction="row" justifyContent="flex-start" alignItems="center" gap={1}>
                    <PartDownloads output={output} splitParams={splitParams} audioOutput={audioOutput} />
                </Grid>
            )}
            <PartLyrics output={output} splitIndex={splitIndex} setOddVoiceOutputs={setOddVoiceOutputs} />
            <Accordion>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Typography variant="subtitle2" component="p">
                        Events
                    </Typography>
                </AccordionSummary>
                <AccordionDetails>
                    <CopyIconButton text={JSON.stringify(output.events, null, 2)} label="Copy events" />
                    <Grid item justifyContent="flex-start">
                        <JsonView data={output.events} style={jsonStyle} shouldExpandNode={collapseAllNested} />
                    </Grid>
                </AccordionDetails>
            </Accordion>
            {debugInfo && (
                <Accordion>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Typography variant="subtitle2" component="p">
                            Debug Info
                        </Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                        <CopyIconButton text={JSON.stringify(debugInfo, null, 2)} label="Copy debug info" />
                        <Grid item justifyContent="flex-start">
                            <JsonView data={debugInfo} style={jsonStyle} shouldExpandNode={collapseAllNested} />
                        </Grid>
                    </AccordionDetails>
                </Accordion>
            )}
        </Grid>
    );
};
