import React from "react";
import { map } from "lodash";
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, CircularProgress, Typography } from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

import { AboutSection } from "../AboutSection";
import { AppShell } from "../AppShell";
import { LicenseFooter } from "../LicenseFooter";
import { Part } from "../Part";
import { StatusArea } from "../StatusArea";
import { TopBar } from "../TopBar";
import { TransportBar } from "../TransportBar";
import { UploadButton } from "../UploadButton";
import { Voice } from "../../oddvoices/oddvoicesUtils";
import { PlaybackProvider } from "../../playback/PlaybackProvider";
import { useLayout } from "../../layout/useLayout";
import { useScoreAppearance } from "../../theme/useScoreAppearance";
import { useSinger } from "./useSinger";

// The sheet music renderer is large and only needed once a file is uploaded, so load it on demand.
const OpenSheetMusicDisplay = React.lazy(() => import("../OpenSheetMusicDisplay"));

function App() {
    const layout = useLayout();
    const singer = useSinger();
    // The "Score appearance" control comes with the score pane (task 4.4); until then the score matches the theme.
    const { resolved: scoreAppearance } = useScoreAppearance();
    const { rawFile, oddVoiceOutputs, audioOutputs, isLoadingApp } = singer;

    return (
        <PlaybackProvider
            audioOutputs={audioOutputs}
            regeneratingParts={singer.regeneratingParts}
            scoreVersion={singer.scoreVersion}
        >
            <AppShell
                layout={layout}
                top={
                    <TopBar
                        layout={layout}
                        status={<StatusArea status={singer.status} onRetry={singer.retry} />}
                        actions={
                            !isLoadingApp && (
                                <UploadButton
                                    setOddVoiceOutputs={singer.setOddVoiceOutputs}
                                    resetAudioOutputs={singer.resetForNewScore}
                                    setRawFile={singer.setRawFile}
                                    onUploadError={singer.setUploadError}
                                />
                            )
                        }
                    />
                }
                transport={oddVoiceOutputs.length > 0 && <TransportBar />}
            >
                <Box
                    sx={{
                        maxWidth: 960,
                        marginInline: "auto",
                        paddingInline: 2,
                        paddingBlock: 2,
                        display: "flex",
                        flexDirection: "column",
                        gap: 3,
                    }}
                >
                    {singer.uploadError && <Alert severity="error">{singer.uploadError}</Alert>}

                    {/* The score moves to its own pane per layout in task 4.2. */}
                    <Accordion variant="outlined">
                        <AccordionSummary disabled={!rawFile} expandIcon={rawFile ? <ExpandMoreIcon /> : null}>
                            <Typography variant="body1" textAlign="center" width="100%">
                                {rawFile ? "View MusicXML" : "Upload a MusicXML file to view it here."}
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

                    {!isLoadingApp && oddVoiceOutputs.length > 0 && (
                        <Box sx={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "stretch" }}>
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
                                    generationError={singer.partErrors[i]}
                                    customVoiceForPart={singer.customVoicePerPart?.[i] ?? Voice.air}
                                    setCustomVoicePerPart={singer.setCustomVoicePerPart}
                                    setOddVoiceOutputs={singer.setOddVoiceOutputs}
                                />
                            ))}
                        </Box>
                    )}

                    <Accordion>
                        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                            <Typography variant="h6" component="h2">
                                About Oddvoices
                            </Typography>
                        </AccordionSummary>
                        <AccordionDetails>
                            <AboutSection />
                        </AccordionDetails>
                    </Accordion>
                    <LicenseFooter />
                </Box>
            </AppShell>
        </PlaybackProvider>
    );
}

export default App;
