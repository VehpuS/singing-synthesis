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
import { partSectionId } from "../Part/partSectionId";
import { SkipLinks } from "../SkipLinks";
import { StatusArea } from "../StatusArea";
import { TopBar } from "../TopBar";
import { TransportBar } from "../TransportBar";
import { UploadButton } from "../UploadButton";
import { Voice, voiceEngine } from "../../oddvoices/oddvoicesUtils";
import { ScoreLanguageControl } from "../LanguageDialog/ScoreLanguageControl";
import { ScorePane } from "../ScorePane";
import { ScoreAppearanceControl } from "../ScorePane/ScoreAppearanceControl";
import { PlaybackProvider } from "../../playback/PlaybackProvider";
import { useLayout } from "../../layout/useLayout";
import { useFileDrop } from "../../layout/useFileDrop";
import { EmptyState } from "../EmptyState";
import { useScoreAppearance } from "../../theme/useScoreAppearance";
import { useSinger, type LoadOutcome } from "./useSinger";
import { useSampleLink } from "./useSampleLink";
import { lyricsWords } from "./readScore";
import { CHOIR_SAMPLE, type SampleScore } from "../../samples";
import { AgentTools } from "../../agentTools/AgentTools";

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
    // The score's lyrics language matters only to Sinsy, so it shows while any part is sung by Sinsy.
    const anySungBySinsy = oddVoiceOutputs.some(
        (_, i) => voiceEngine(singer.customVoicePerPart?.[i] ?? Voice.air) === "sinsy"
    );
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
    const { loadScore, setUploadError } = singer;
    // "Try a sample score" and the language demos: a score from `public/samples/`, every part starting on the sample's voice.
    const trySample = React.useCallback(
        async (sample: SampleScore): Promise<LoadOutcome> => {
            try {
                const response = await fetch(`${import.meta.env.BASE_URL}samples/${sample.file}`);
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return loadScore(sample.file, await response.text(), { voice: sample.voice });
            } catch (error) {
                console.warn("Could not load the sample score", error);
                const message = "Couldn't load the sample score. Check your connection and try again.";
                setUploadError(message);
                return { loaded: false, error: message };
            }
        },
        [loadScore, setUploadError]
    );
    // A link such as ?sample=satb-short opens with that sample loaded (openspec/changes/agent-access, A.15).
    useSampleLink(trySample, setUploadError);
    // Desktop: a MusicXML file dropped anywhere on the window loads like an upload.
    const dragging = useFileDrop(layout === "desktop" && !isLoadingApp, singer.loadFile);
    const about = (
        <>
            <AboutSection />
            <LicenseFooter />
        </>
    );

    const hasParts = !isLoadingApp && oddVoiceOutputs.length > 0;
    // The parts are covered by the score in phone portrait and hidden while it is expanded in landscape.
    const partsShown = hasParts && !(scoreOpen && layout === "portrait") && !(scoreExpanded && layout === "landscape");

    return (
        <PlaybackProvider
            audioOutputs={audioOutputs}
            regeneratingParts={singer.regeneratingParts}
            scoreVersion={singer.scoreVersion}
        >
            {/* Tools for agents, in browsers that offer WebMCP (openspec/changes/agent-access); renders nothing. */}
            <AgentTools singer={singer} loadSample={trySample} />
            <AppShell
                layout={layout}
                skipLinks={
                    hasParts && (
                        <SkipLinks
                            links={[
                                ...(partsShown
                                    ? [
                                          {
                                              label: "Skip to parts",
                                              target: () => document.getElementById(partSectionId(0)),
                                          },
                                      ]
                                    : []),
                                {
                                    label: "Skip to playback",
                                    target: () =>
                                        document.querySelector<HTMLElement>(
                                            '[role="group"][aria-label="Playback"] button:not(:disabled)'
                                        ),
                                },
                            ]}
                        />
                    )
                }
                top={
                    <TopBar
                        layout={layout}
                        status={<StatusArea status={singer.status} onRetry={singer.retry} />}
                        hasScore={!!rawFile}
                        scoreOpen={scoreOpen}
                        scoreToggleRef={scoreToggleRef}
                        onToggleScore={() => (scoreOpen ? closeScore() : setScoreChoice(true))}
                        onOpenAbout={() => setAboutOpen(true)}
                        upload={(compact) => (
                            <UploadButton
                                compact={compact}
                                variant="outlined"
                                disabled={isLoadingApp}
                                onFile={singer.loadFile}
                            />
                        )}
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
                            <React.Suspense
                                fallback={
                                    <CircularProgress size={16} aria-label="Loading the score" sx={{ margin: 2 }} />
                                }
                            >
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

                    {!rawFile && (
                        <EmptyState
                            layout={layout}
                            disabled={isLoadingApp}
                            onTrySample={() => void trySample(CHOIR_SAMPLE)}
                            onTryLanguageDemo={(demo) => void trySample(demo)}
                            upload={
                                <UploadButton
                                    label="Upload MusicXML"
                                    size="large"
                                    disabled={isLoadingApp}
                                    onFile={singer.loadFile}
                                />
                            }
                        />
                    )}

                    {!isLoadingApp && oddVoiceOutputs.length > 0 && (
                        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25, alignItems: "stretch" }}>
                            {singer.scoreLanguage && anySungBySinsy && (
                                <ScoreLanguageControl
                                    language={singer.scoreLanguage.language}
                                    guessed={singer.scoreLanguage.guessed}
                                    onChange={singer.setScoreLanguage}
                                />
                            )}
                            {map(oddVoiceOutputs, (oddVoiceOutput, i) => (
                                <Part
                                    key={i}
                                    splitIndex={i}
                                    output={oddVoiceOutput.output}
                                    splitParams={oddVoiceOutput.splitParams}
                                    hasNoLyrics={oddVoiceOutput.hasNoLyrics}
                                    hasNonLatinLyrics={oddVoiceOutput.hasNonLatinLyrics}
                                    debugInfo={oddVoiceOutput?.unparsedPartEvents}
                                    uscore={oddVoiceOutput.uscore}
                                    sinsySyllableCount={oddVoiceOutput.sinsySyllableCount}
                                    generatedLyrics={oddVoiceOutput.generatedLyrics}
                                    sinsyScoreLyrics={oddVoiceOutput.sinsyScoreLyrics}
                                    lyricsLanguage={oddVoiceOutput.lyricsLanguage}
                                    lyricsLanguageOverride={oddVoiceOutput.lyricsLanguageOverride}
                                    wordLanguageOverrides={oddVoiceOutput.wordLanguageOverrides}
                                    lyricsWordsOf={(lyrics, choices) => lyricsWords(oddVoiceOutput, lyrics, choices)}
                                    scoreLanguage={singer.scoreLanguage?.language}
                                    onChangeLanguage={(language) => singer.setPartLanguage(i, language)}
                                    lyricsEvents={oddVoiceOutput?.unparsedPartEvents?.lyricsEvents}
                                    audioOutput={audioOutputs[i]}
                                    generationError={singer.partErrors[i]}
                                    regenerating={!!singer.regeneratingParts[i]}
                                    onRetry={() => singer.retryPart(i)}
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
                                {/* The heading wraps the button: a heading inside a button is not listed as one. */}
                                <Typography variant="h6" component="h2">
                                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>About MusicXML Singer</AccordionSummary>
                                </Typography>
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
                <DialogTitle>About MusicXML Singer</DialogTitle>
                <DialogContent dividers>{about}</DialogContent>
                <DialogActions>
                    <Button onClick={() => setAboutOpen(false)}>Close</Button>
                </DialogActions>
            </Dialog>
            {dragging && (
                <Box
                    aria-hidden
                    sx={{
                        position: "fixed",
                        inset: 0,
                        zIndex: (theme) => theme.zIndex.modal + 1,
                        display: "grid",
                        placeItems: "center",
                        pointerEvents: "none",
                        backgroundColor: "background.default",
                        opacity: 0.92,
                        outline: 3,
                        outlineStyle: "dashed",
                        outlineColor: "primary.main",
                        outlineOffset: -12,
                    }}
                >
                    <Typography variant="h5" component="p">
                        Drop the MusicXML file to load it
                    </Typography>
                </Box>
            )}
        </PlaybackProvider>
    );
}

export default App;
