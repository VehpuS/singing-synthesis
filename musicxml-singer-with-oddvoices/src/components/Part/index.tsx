import React from "react";
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Alert,
    CircularProgress,
    Grid,
    Typography,
    useTheme,
} from "@mui/material";
import { JsonView, collapseAllNested, darkStyles, defaultStyles } from "react-json-view-lite";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

import { PartPlayback } from "./PartPlayback";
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
import { colors, focusRingOffset, focusRingWidth } from "../../theme";

export interface PartProps {
    output: OddVoiceJSON;
    splitParams: SplitParams;
    /** The score gives this part no words, so it is sung on "ah". */
    hasNoLyrics?: boolean;
    audioOutput?: Uint8Array;
    /** Set when the part's latest generation failed; its previous audio, if any, is kept. */
    generationError?: PartGenerationError;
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
    splitIndex,
    debugInfo,
    lyricsEvents,
    setCustomVoicePerPart,
    setOddVoiceOutputs,
}) => {
    const jsonStyle = useTheme().palette.mode === "dark" ? darkStyles : defaultStyles;
    const partLabel = `${splitParams.partName}${splitParams.numVoices > 1 ? ` (voice ${splitParams.voice})` : ""}${
        splitParams.largestChordLvl > 1 ? ` - chord level ${splitParams.chordLevel}/${splitParams.largestChordLvl}` : ""
    }`;
    return (
        <Grid
            item
            container
            direction="column"
            component="section"
            id={partSectionId(splitIndex)}
            aria-labelledby={`${partSectionId(splitIndex)}-heading`}
            // The target of "Skip to parts"; not a Tab stop of its own.
            tabIndex={-1}
            sx={(theme) => ({
                borderRadius: 1,
                "&:focus": { outline: "none" },
                "&:focus-visible": {
                    outline: `${focusRingWidth}px solid ${colors[theme.palette.mode].focusRing}`,
                    outlineOffset: focusRingOffset,
                },
            })}
        >
            <Grid item container direction="row" justifyContent="flex-start" alignItems="center" gap={2} pb={1}>
                <Grid item>
                    <Typography variant="subtitle1" component="p">
                        Part {splitIndex + 1}
                    </Typography>
                </Grid>
                <Grid item>
                    <Typography variant="h6" component="h2" id={`${partSectionId(splitIndex)}-heading`} color="primary">
                        {partLabel}
                    </Typography>
                </Grid>
            </Grid>
            {hasNoLyrics && (
                <Typography variant="body2" color="text.secondary" pb={1}>
                    This part has no lyrics in the score, so it is sung on &ldquo;ah&rdquo;.
                </Typography>
            )}
            {generationError && (
                <Alert severity="error" sx={{ marginBlockEnd: 1 }}>
                    {generationErrorText(generationError)}
                </Alert>
            )}
            {audioOutput ? (
                <Grid item container direction="row" justifyContent="flex-start" alignItems="center" gap={1}>
                    <Grid item>
                        <PartPlayback splitIndex={splitIndex} lyricsEvents={lyricsEvents} />
                    </Grid>
                    <PartDownloads output={output} splitParams={splitParams} audioOutput={audioOutput} />
                    <Grid item>
                        <VoiceSelect
                            customVoiceForPart={customVoiceForPart}
                            splitIndex={splitIndex}
                            partLabel={partLabel}
                            setCustomVoicePerPart={setCustomVoicePerPart}
                        />
                    </Grid>
                </Grid>
            ) : generationError ? null : (
                <Grid item container direction="row" justifyContent="flex-start" alignItems="center" p={1} gap={3}>
                    <CircularProgress size={20} aria-hidden="true" />
                    <Typography variant="subtitle1" component="p">
                        Generating audio output...
                    </Typography>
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
