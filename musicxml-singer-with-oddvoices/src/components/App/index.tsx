import React from "react";
import { map } from "lodash";
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Alert,
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Typography,
} from "@mui/material";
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
import { ScorePane } from "../ScorePane";
import { ScoreAppearanceControl } from "../ScorePane/ScoreAppearanceControl";
import { PlaybackProvider } from "../../playback/PlaybackProvider";
import { useLayout } from "../../layout/useLayout";
import { useScoreAppearance } from "../../theme/useScoreAppearance";
import { useSinger } from "./useSinger";

// The sheet music renderer is large and only needed once a file is uploaded, so load it on demand.
const OpenSheetMusicDisplay = React.lazy(() => import("../OpenSheetMusicDisplay"));

function App() {
    const layout = useLayout();
    const singer = useSinger();
    const {
        appearance: scoreAppearanceChoice,
        setAppearance: setScoreAppearance,
        resolved: scoreAppearance,
    } = useScoreAppearance();
    const { rawFile, oddVoiceOutputs, audioOutputs, isLoadingApp } = singer;
    // Shown by default on desktop, where it has its own column; on phones it opens on request (design Decision 2).
    const [scoreChoice, setScoreChoice] = React.useState<boolean>();
    const scoreOpen = !!rawFile && (scoreChoice ?? layout === "desktop");
    const [scoreExpanded, setScoreExpanded] = React.useState(false);
    const scoreToggleRef = React.useRef<HTMLButtonElement>(null);
    const closeScore = () => {
        setScoreChoice(false);
        setScoreExpanded(false);
        // Back to the control that opened it (the pane, and with it the focus, goes away).
        requestAnimationFrame(() => scoreToggleRef.current?.focus());
    };
    const [aboutOpen, setAboutOpen] = React.useState(false);
    const about = (
        <>
            <AboutSection />
            <LicenseFooter />
        </>
    );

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
                        hasScore={!!rawFile}
                        scoreOpen={scoreOpen}
                        scoreToggleRef={scoreToggleRef}
                        onToggleScore={() => (scoreOpen ? closeScore() : setScoreChoice(true))}
                        onOpenAbout={() => setAboutOpen(true)}
                        upload={(compact) =>
                            !isLoadingApp && (
                                <UploadButton
                                    compact={compact}
                                    variant="outlined"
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
                scoreExpanded={scoreExpanded}
                score={
                    scoreOpen && (
                        <ScorePane
                            layout={layout}
                            expanded={scoreExpanded}
                            onToggleExpanded={() => setScoreExpanded((expanded) => !expanded)}
                            onClose={closeScore}
                            headerControls={
                                <ScoreAppearanceControl
                                    value={scoreAppearanceChoice}
                                    onChange={setScoreAppearance}
                                    compact={layout !== "desktop"}
                                />
                            }
                        >
                            <React.Suspense fallback={<CircularProgress size={16} sx={{ margin: 2 }} />}>
                                <OpenSheetMusicDisplay file={rawFile} appearance={scoreAppearance} />
                            </React.Suspense>
                        </ScorePane>
                    )
                }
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

                    {/* On phones About and the licences follow the parts; on desktop they are in a dialog (More → About). */}
                    {layout !== "desktop" && (
                        <>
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
                        </>
                    )}
                </Box>
            </AppShell>
            <Dialog
                open={aboutOpen && layout === "desktop"}
                onClose={() => setAboutOpen(false)}
                maxWidth="md"
                scroll="paper"
            >
                <DialogTitle>About Oddvoices</DialogTitle>
                <DialogContent dividers>{about}</DialogContent>
                <DialogActions>
                    <Button onClick={() => setAboutOpen(false)}>Close</Button>
                </DialogActions>
            </Dialog>
        </PlaybackProvider>
    );
}

export default App;
