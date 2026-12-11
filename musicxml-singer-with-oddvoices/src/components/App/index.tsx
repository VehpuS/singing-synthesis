import React from "react";
import { forEach, map, some } from "lodash";
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Alert,
    CircularProgress,
    Divider,
    Grid,
    Paper,
    Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ErrorIcon from "@mui/icons-material/Error";

import { AboutSection } from "../AboutSection";
import { TransportBar } from "../TransportBar";
import { UploadButton } from "../UploadButton";
import { LicenseFooter } from "../LicenseFooter";
import { Part } from "../Part";
import { createSplitOddVoiceJsonInputsFromMusicXml } from "../../oddVoiceJSON";
import { useGenerateAudio } from "./useGenerateAudio";
import { Voice } from "../../oddvoices/oddvoicesUtils";
import { PlaybackProvider } from "../../playback/PlaybackProvider";
import { useScoreAppearance } from "../../theme/useScoreAppearance";

// The sheet music renderer is large and only needed once a file is uploaded, so load it on demand.
const OpenSheetMusicDisplay = React.lazy(() => import("../OpenSheetMusicDisplay"));

function App() {
    const [rawFile, setRawFile] = React.useState<string>("");
    // The "Score appearance" control comes with the score pane (task 4.4); until then the score matches the theme.
    const { resolved: scoreAppearance } = useScoreAppearance();
    const [oddVoiceOutputs, setOddVoiceOutputs] = React.useState<
        ReturnType<typeof createSplitOddVoiceJsonInputsFromMusicXml>
    >([]);

    const {
        audioOutputs,
        regeneratingParts,
        partErrors,
        isLoadingApp,
        isLoadingVoice,
        voiceLoadingFailed,
        resetAudioOutputs,
        generateAudioForPart,
    } = useGenerateAudio();

    const [uploadError, setUploadError] = React.useState<string | null>(null);

    // Goes up with each new score, so playback stops and releases the previous score's parts.
    const [scoreVersion, setScoreVersion] = React.useState(0);
    const resetForNewScore = React.useCallback(() => {
        resetAudioOutputs();
        setScoreVersion((version) => version + 1);
    }, [resetAudioOutputs]);

    const [customVoicePerPart, setCustomVoicePerPart] = React.useState<Array<Voice | undefined>>([]);

    // Synthesis runs in a web worker; generateAudioForPart skips parts whose input hasn't changed.
    React.useEffect(() => {
        forEach(oddVoiceOutputs, (oddVoiceOutput, i) => {
            const oddVoiceJson = oddVoiceOutput?.output;
            if (oddVoiceJson) {
                const voice = customVoicePerPart?.[i] ?? Voice.air;
                void generateAudioForPart(oddVoiceJson, i, voice).then((result) => {
                    // The voice failed: show the voice the part's audio still uses, not the one that failed.
                    const voiceInUse = result.ok === false ? result.error.voiceInUse : undefined;
                    if (voiceInUse && voiceInUse !== voice) {
                        setCustomVoicePerPart((prev) => {
                            if ((prev[i] ?? Voice.air) !== voice) return prev;
                            const next = [...prev];
                            next[i] = voiceInUse;
                            return next;
                        });
                    }
                });
            }
        });
    }, [generateAudioForPart, customVoicePerPart, oddVoiceOutputs]);

    const isGeneratingAudio = some(oddVoiceOutputs, (_, i) => !audioOutputs[i]);

    return (
        <PlaybackProvider audioOutputs={audioOutputs} regeneratingParts={regeneratingParts} scoreVersion={scoreVersion}>
            <Paper elevation={1} sx={{ maxWidth: 800, paddingInline: 3, marginInline: "auto", marginBlock: 2 }}>
                <Accordion
                    variant="outlined"
                    sx={{
                        // Below the notch: the page reaches under it (viewport-fit=cover). The shell replaces this in 3.2.
                        top: "env(safe-area-inset-top, 0px)",
                        position: "sticky",
                        zIndex: 1,
                        backgroundColor: (theme) => theme.palette.background.paper,
                    }}
                >
                    <AccordionSummary disabled={!rawFile} expandIcon={rawFile ? <ExpandMoreIcon /> : null}>
                        <Typography variant="body1" textAlign="center" width="100%">
                            {isLoadingApp ? (
                                <>
                                    <CircularProgress />
                                    Loading app...
                                </>
                            ) : voiceLoadingFailed ? (
                                <>
                                    <ErrorIcon />
                                    Error loading voice!
                                </>
                            ) : isLoadingVoice ? (
                                <>
                                    <CircularProgress size={16} /> Loading voices...
                                </>
                            ) : isGeneratingAudio ? (
                                <>
                                    <CircularProgress size={16} /> Generating audio...
                                </>
                            ) : rawFile ? (
                                "View MusicXML"
                            ) : (
                                "Upload a MusicXML file to view it here."
                            )}
                        </Typography>
                    </AccordionSummary>
                    <AccordionDetails sx={{ overflow: "auto", height: 300 }}>
                        {rawFile && (
                            <React.Suspense fallback={<CircularProgress size={16} />}>
                                <OpenSheetMusicDisplay file={rawFile} appearance={scoreAppearance} />
                            </React.Suspense>
                        )}
                    </AccordionDetails>
                </Accordion>

                {!isLoadingApp && (
                    <>
                        <Grid
                            item
                            sx={{
                                top: "calc(50px + env(safe-area-inset-top, 0px))",
                                position: "sticky",
                                zIndex: 1,
                            }}
                        >
                            <Paper
                                elevation={0}
                                sx={{
                                    display: "flex",
                                    border: (theme) => `1px solid ${theme.palette.divider}`,
                                    flexWrap: "wrap",
                                }}
                            >
                                <UploadButton
                                    setOddVoiceOutputs={setOddVoiceOutputs}
                                    resetAudioOutputs={resetForNewScore}
                                    setRawFile={setRawFile}
                                    onUploadError={setUploadError}
                                />
                                {oddVoiceOutputs.length > 0 && <TransportBar />}
                            </Paper>
                        </Grid>
                        {uploadError && (
                            <Alert severity="error" sx={{ marginBlockStart: 1 }}>
                                {uploadError}
                            </Alert>
                        )}
                        <Divider />
                        <Grid container direction="column" gap={3} alignItems="center" paddingBlock={2}>
                            <Grid item container direction="column" gap={3} alignItems="center" alignSelf="center">
                                {map(oddVoiceOutputs, (oddVoiceOutput, i) => (
                                    <Part
                                        key={i}
                                        splitIndex={i}
                                        output={oddVoiceOutput.output}
                                        splitParams={oddVoiceOutput.splitParams}
                                        hasNoLyrics={oddVoiceOutput.hasNoLyrics}
                                        debugInfo={oddVoiceOutput?.unparsedPartEvents}
                                        lyricsEvents={oddVoiceOutput?.unparsedPartEvents?.lyricsEvents}
                                        audioOutput={audioOutputs[i]}
                                        generationError={partErrors[i]}
                                        customVoiceForPart={customVoicePerPart?.[i] ?? Voice.air}
                                        setCustomVoicePerPart={setCustomVoicePerPart}
                                        setOddVoiceOutputs={setOddVoiceOutputs}
                                    />
                                ))}
                            </Grid>
                        </Grid>
                    </>
                )}

                <Grid container direction="column" gap={3} alignItems="center" paddingBlock={2}>
                    <Accordion>
                        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                            <Typography variant="h6">About Oddvoices</Typography>
                        </AccordionSummary>
                        <AccordionDetails>
                            <AboutSection />
                        </AccordionDetails>
                    </Accordion>
                </Grid>
                <Divider />
                <LicenseFooter />
            </Paper>
        </PlaybackProvider>
    );
}

export default App;
