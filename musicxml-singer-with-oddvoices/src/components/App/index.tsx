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
import CloseIcon from "@mui/icons-material/Close";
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
import { APP_NAME } from "../../appName";
import { Voice } from "../../oddvoices/oddvoicesUtils";
import { ImportNote } from "../ImportNote";
import { LyricsLanguagesDialog } from "../LyricsLanguages";
import { ScoreLanguagesControl } from "../LyricsLanguages/ScoreLanguagesControl";
import { ScoreVersesControl } from "../ScoreVersesControl";
import { ScorePane } from "../ScorePane";
import { ScoreAppearanceControl } from "../ScorePane/ScoreAppearanceControl";
import { PlaybackProvider } from "../../playback/PlaybackProvider";
import { useLayout } from "../../layout/useLayout";
import { useFileDrop } from "../../layout/useFileDrop";
import { EmptyState } from "../EmptyState";
import {
  PartsSkeleton,
  ScoreColumnSkeleton,
  TransportSkeleton,
} from "../ScoreSkeleton";
import { useScoreAppearance } from "../../theme/useScoreAppearance";
import { useSinger, type LoadOutcome } from "./useSinger";
import { useSampleLink } from "./useSampleLink";
import {
  hasEditedLyrics,
  verseNumbers,
} from "./readScore";
import { CHOIR_SAMPLE, type SampleScore } from "../../samples";
import { AgentTools } from "../../agentTools/AgentTools";
import { HelpDialog } from "../../help/HelpDialog";
import { useHelpLink } from "../../help/useHelpLink";
import { NewVersionNotice } from "../../version/NewVersionNotice";

// The sheet music renderer is large and only needed once a file is uploaded, so load it on demand.
const OpenSheetMusicDisplay = React.lazy(
  () => import("../OpenSheetMusicDisplay"),
);

function App() {
  const layout = useLayout();
  const singer = useSinger();
  const {
    appearance: scoreAppearanceChoice,
    setAppearance: setScoreAppearance,
    resolved: scoreAppearance,
  } = useScoreAppearance();
  const {
    rawFile,
    oddVoiceOutputs,
    audioOutputs,
    isLoadingApp,
    appLoadFailed,
    readingScore,
  } = singer;
  // While a score is read the page shows skeletons of what comes next (openspec/changes/score-loading-skeleton).
  const reading = !!readingScore;
  // "Lyrics languages" (align-lyrics-languages): whether it is open, the part it opened with, and what opened it.
  const [languagesOpen, setLanguagesOpen] = React.useState(false);
  const [languagesPart, setLanguagesPart] = React.useState(0);
  const languagesOpener = React.useRef<HTMLElement | null>(null);
  const openLanguages = (part: number, opener: HTMLElement | null) => {
    languagesOpener.current = opener;
    setLanguagesPart(part);
    setLanguagesOpen(true);
  };
  const firstWithWords = oddVoiceOutputs.findIndex((part) => !part.hasNoLyrics);
  // Shown by default on desktop, where it has its own column; on phones it opens on request (design Decision 2).
  const [scoreChoice, setScoreChoice] = React.useState<boolean>();
  const scoreOpen =
    !reading && !!rawFile && (scoreChoice ?? layout === "desktop");
  const [scoreExpanded, setScoreExpanded] = React.useState(false);
  const scoreToggleRef = React.useRef<HTMLButtonElement>(null);
  const closeScore = () => {
    setScoreChoice(false);
    setScoreExpanded(false);
    // Back to the control that opened it (the pane, and with it the focus, goes away).
    requestAnimationFrame(() => scoreToggleRef.current?.focus());
  };
  // Back to the start, to upload another score or try a sample (language-demo-samples F.2).
  const startOver = () => {
    singer.closeScore();
    setScoreChoice(undefined);
    setScoreExpanded(false);
    // A ?sample= link would load its sample again on the next visit or reload.
    const url = new URL(window.location.href);
    if (url.searchParams.has("sample")) {
      url.searchParams.delete("sample");
      window.history.replaceState(window.history.state, "", url);
    }
  };
  const [aboutOpen, setAboutOpen] = React.useState(false);
  // The Help guide (openspec/changes/user-guide): from the top bar, the empty state, or a #help link.
  const { help, openHelp, closeHelp } = useHelpLink();
  const { loadScore, setUploadError } = singer;
  // "Try a sample score" and the language demos: a score from `public/samples/`, loaded like an upload, so each part
  // keeps its voice (keep-voice-every-language).
  const trySample = React.useCallback(
    async (sample: SampleScore): Promise<LoadOutcome> => {
      try {
        // The loading state shows while the sample is fetched, too.
        const text = fetch(
          `${import.meta.env.BASE_URL}samples/${sample.file}`,
        ).then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.text();
        });
        return await loadScore(sample.file, text);
      } catch (error) {
        console.warn("Could not load the sample score", error);
        const message =
          "Couldn't load the sample score. Check your connection and try again.";
        setUploadError(message);
        return { loaded: false, error: message };
      }
    },
    [loadScore, setUploadError],
  );
  // A link such as ?sample=satb-short opens with that sample loaded (openspec/changes/agent-access, A.15).
  useSampleLink(trySample, setUploadError);
  // Desktop: a score file dropped anywhere on the window loads like an upload.
  const dragging = useFileDrop(
    layout === "desktop" && !appLoadFailed && !reading,
    singer.loadFile,
  );
  const about = (
    <>
      <AboutSection
        onOpenHelp={() => {
          setAboutOpen(false);
          openHelp();
        }}
        onFollowHelpLink={() => setAboutOpen(false)}
      />
      <LicenseFooter />
    </>
  );

  const hasParts = !isLoadingApp && !reading && oddVoiceOutputs.length > 0;
  // The parts are covered by the score in phone portrait and hidden while it is expanded in landscape.
  const partsShown =
    hasParts &&
    !(scoreOpen && layout === "portrait") &&
    !(scoreExpanded && layout === "landscape");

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
                      '[role="group"][aria-label="Playback"] button:not(:disabled)',
                    ),
                },
              ]}
            />
          )
        }
        top={
          <TopBar
            layout={layout}
            status={
              <StatusArea status={singer.status} onRetry={singer.retry} />
            }
            hasScore={!!rawFile}
            scoreOpen={scoreOpen}
            scoreToggleRef={scoreToggleRef}
            onToggleScore={() =>
              scoreOpen ? closeScore() : setScoreChoice(true)
            }
            onOpenAbout={() => setAboutOpen(true)}
            onOpenHelp={openHelp}
            upload={(compact) => (
              <UploadButton
                compact={compact}
                variant="outlined"
                disabled={appLoadFailed || reading}
                onFile={singer.loadFile}
              />
            )}
          />
        }
        transport={
          reading ? (
            <TransportSkeleton layout={layout} />
          ) : (
            oddVoiceOutputs.length > 0 && <TransportBar />
          )
        }
        scoreExpanded={scoreExpanded}
        score={
          // Desktop opens the score by default, so its column is part of what comes next.
          reading && layout === "desktop" ? (
            <ScoreColumnSkeleton />
          ) : (
            scoreOpen && (
              <ScorePane
                layout={layout}
                expanded={scoreExpanded}
                onToggleExpanded={() =>
                  setScoreExpanded((expanded) => !expanded)
                }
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
                    <CircularProgress
                      size={16}
                      aria-label="Loading the score"
                      sx={{ margin: 2 }}
                    />
                  }
                >
                  <OpenSheetMusicDisplay
                    file={rawFile}
                    appearance={scoreAppearance}
                  />
                </React.Suspense>
              </ScorePane>
            )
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
          {singer.uploadError && (
            <Alert severity="error">{singer.uploadError}</Alert>
          )}

          {/* A score chosen while the singer loads waits for it, as skeletons (score-loading-skeleton F.3). */}
          {(reading || (isLoadingApp && oddVoiceOutputs.length > 0)) && (
            <PartsSkeleton layout={layout} />
          )}

          {!rawFile && !reading && (
            <EmptyState
              layout={layout}
              disabled={appLoadFailed}
              onTrySample={() => void trySample(CHOIR_SAMPLE)}
              onTryLanguageDemo={(demo) => void trySample(demo)}
              onOpenHelp={openHelp}
              upload={
                <UploadButton
                  label="Upload MusicXML"
                  size="large"
                  disabled={appLoadFailed}
                  onFile={singer.loadFile}
                />
              }
            />
          )}

          <ImportNote text={hasParts ? singer.importNote : undefined} />
          {hasParts && (
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                gap: 1.25,
                alignItems: "stretch",
              }}
            >
              {singer.lyricsLanguages && firstWithWords >= 0 && (
                <ScoreLanguagesControl
                  languages={singer.lyricsLanguages}
                  onOpen={(button) => openLanguages(firstWithWords, button)}
                />
              )}
              {singer.scoreVerses && (
                <ScoreVersesControl
                  verses={singer.scoreVerses}
                  editedLyrics={oddVoiceOutputs.some(hasEditedLyrics)}
                  onChange={(choice) => void singer.setScoreVerses(choice)}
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
                  languages={singer.lyricsLanguages}
                  hasChosenLanguage={oddVoiceOutput.hasChosenLanguage}
                  onOpenLanguages={(button) => openLanguages(i, button)}
                  lyricsEvents={
                    oddVoiceOutput?.unparsedPartEvents?.lyricsEvents
                  }
                  audioOutput={audioOutputs[i]}
                  generationError={singer.partErrors[i]}
                  regenerating={!!singer.regeneratingParts[i]}
                  onRetry={() => singer.retryPart(i)}
                  pronunciationFailed={!!singer.pronunciationFailures[i]}
                  onRetryPronunciation={() => singer.retryPronunciation(i)}
                  customVoiceForPart={
                    singer.customVoicePerPart?.[i] ?? Voice.air
                  }
                  setCustomVoicePerPart={singer.setCustomVoicePerPart}
                  setOddVoiceOutputs={singer.setOddVoiceOutputs}
                />
              ))}
              <Button
                variant="text"
                startIcon={<CloseIcon />}
                onClick={startOver}
                sx={{ alignSelf: "center" }}
              >
                Choose another score
              </Button>
            </Box>
          )}

          {/* On phones About and the licences follow the parts; on desktop they are in a dialog (More → About). */}
          {layout !== "desktop" && (
            <>
              <Accordion>
                {/* The heading wraps the button: a heading inside a button is not listed as one. */}
                <Typography variant="h6" component="h2">
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    About {APP_NAME}
                  </AccordionSummary>
                </Typography>
                <AccordionDetails>
                  <AboutSection onOpenHelp={openHelp} />
                </AccordionDetails>
              </Accordion>
              <LicenseFooter />
            </>
          )}
        </Box>
      </AppShell>
      <NewVersionNotice />
      {singer.lyricsLanguages && hasParts && (
        <LyricsLanguagesDialog
          open={languagesOpen}
          initialPart={languagesPart}
          parts={oddVoiceOutputs}
          bars={singer.bars ?? []}
          verses={verseNumbers(singer.scoreVerses)}
          languages={singer.lyricsLanguages}
          guessedLanguage={
            singer.guessedLanguage ?? singer.lyricsLanguages.song.language
          }
          onDone={singer.setLyricsLanguages}
          onClose={() => setLanguagesOpen(false)}
          returnFocusTo={languagesOpener}
        />
      )}
      <HelpDialog
        layout={layout}
        open={help.open}
        section={help.section}
        onClose={closeHelp}
      />
      <Dialog
        open={aboutOpen && layout === "desktop"}
        onClose={() => setAboutOpen(false)}
        maxWidth="md"
        scroll="paper"
      >
        <DialogTitle>About {APP_NAME}</DialogTitle>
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
            Drop the file to load it
          </Typography>
        </Box>
      )}
    </PlaybackProvider>
  );
}

export default App;
