import React from "react";
import { filter, forEach } from "lodash";

import { Voice } from "../../oddvoices/oddvoicesUtils";
import { appStatus } from "../StatusArea/appStatus";
import { lyricNotesFor } from "../../oddVoiceJSON/lyricNotes";
import { useGenerateAudio } from "./useGenerateAudio";
import type { VerseChoice } from "../../musicXmlParsing/playOrder";
import { withLyricsLanguage, type ScoreParts, type ScoreVerses } from "./readScore";
import {
  openScoreFile,
  ScoreFileError,
  type OpenedScore,
} from "../../scoreFiles";
import { readScoreOffPage } from "../../scoreReading";

/** What loading a score came to: loaded, or the message the page shows instead. */
export type LoadOutcome = { loaded: true } | { loaded: false; error: string };

/**
 * The app's state: the uploaded score, its parts and their voices, generation (in a web worker) and the one status
 * the app shows. `App` only arranges what this returns.
 */
export const useSinger = () => {
  const [rawFile, setRawFile] = React.useState<string>("");
  const [oddVoiceOutputs, setOddVoiceOutputs] = React.useState<ScoreParts>([]);
  const [, startTransition] = React.useTransition();

  const {
    audioOutputs,
    regeneratingParts,
    partErrors,
    pronunciationFailures,
    isLoadingApp,
    appLoadFailed,
    retryApp,
    isLoadingVoice,
    failedVoices,
    retryFailedVoices,
    resetAudioOutputs,
    generateAudioForPart,
    retryPart,
    retryPronunciation,
  } = useGenerateAudio();

  const [uploadError, setUploadError] = React.useState<string | null>(null);

  const [customVoicePerPart, setCustomVoicePerPart] = React.useState<
    Array<Voice | undefined>
  >([]);

  // The language Sinsy sings the score's lyrics in (sinsy-languages 5.2): guessed when the score is read, until chosen.
  const [scoreLanguage, setScoreLanguageState] = React.useState<{
    language: string;
    guessed: boolean;
  }>();

  // How a score with several verses is sung (sing-repeats-and-verses); undefined for a score with one.
  const [scoreVerses, setScoreVersesState] = React.useState<ScoreVerses>();

  // What the app left out of the open song, one from a singing editor (import-utau-projects); undefined for any other.
  const [importNote, setImportNote] = React.useState<string>();

  // Goes up with each new score, so playback stops and releases the previous score's parts.
  const [scoreVersion, setScoreVersion] = React.useState(0);
  const resetForNewScore = React.useCallback(() => {
    resetAudioOutputs();
    setScoreVersion((version) => version + 1);
  }, [resetAudioOutputs]);

  // The file name of the score being read, from the moment it is chosen until its parts are listed
  // (openspec/changes/score-loading-skeleton): the page shows skeletons meanwhile.
  const [readingScore, setReadingScore] = React.useState<string | null>(null);
  // Goes up with each load, so an older load that finishes late doesn't replace a newer one.
  const latestLoad = React.useRef(0);

  /**
   * Load a score: the upload button, a dropped file, the samples and the agent tools all come here, with its text, an
   * opened file, or a promise of either (a file being read, a sample being fetched). The page shows the loading state
   * at once, and the score is read in a web worker (or, where there is none, on the page once the loading state is
   * painted). A file that can't be used keeps the current score and sets `uploadError`, as does a promise that fails
   * with a `ScoreFileError` (an .mxl that can't be opened). Resolves to whether the score was loaded, and the error if
   * not; any other failed promise ends the loading state and rejects. Each part keeps the voice it had, whatever the
   * score's language, samples included (keep-voice-every-language).
   */
  const loadScore = React.useCallback(
    async (
      fileName: string,
      score: string | OpenedScore | Promise<string | OpenedScore>,
    ): Promise<LoadOutcome> => {
      const load = ++latestLoad.current;
      const stale = () => load !== latestLoad.current;
      setReadingScore(fileName);
      let opened: OpenedScore;
      try {
        const given = await score;
        opened = typeof given === "string" ? { musicXml: given } : given;
      } catch (error) {
        if (!stale()) setReadingScore(null);
        // A file that can't be opened (a damaged .mxl, say) says why, as an unreadable score does.
        if (error instanceof ScoreFileError) {
          if (stale())
            return {
              loaded: false,
              error: "Another score was chosen while this one loaded.",
            };
          setUploadError(error.message);
          return { loaded: false, error: error.message };
        }
        throw error;
      }
      if (stale())
        return {
          loaded: false,
          error: "Another score was chosen while this one loaded.",
        };
      // Read in a web worker, so a large score doesn't freeze the page (score-loading-skeleton F.1).
      const result = await readScoreOffPage(fileName, opened.musicXml);
      if (stale())
        return {
          loaded: false,
          error: "Another score was chosen while this one loaded.",
        };
      if ("error" in result) {
        setReadingScore(null);
        setUploadError(result.error);
        return { loaded: false, error: result.error };
      }
      setUploadError(null);
      // Clear first so the previous score's parts unmount, then show the new score.
      resetForNewScore();
      setOddVoiceOutputs([]);
      setRawFile("");
      startTransition(() => {
        setOddVoiceOutputs(result.parts);
        setRawFile(opened.musicXml);
        setImportNote(opened.importNote);
        setScoreLanguageState({
          language: result.lyricsLanguage,
          guessed: true,
        });
        setScoreVersesState(result.verses);
        // In the same commit as the parts, so the skeletons are replaced by them.
        setReadingScore(null);
      });
      return { loaded: true };
    },
    [resetForNewScore],
  );
  /**
   * Back to the start (language-demo-samples F.2): the score and its parts go, a score still being read is dropped, and
   * the empty state with its samples shows again. In an app added to an iPhone's Home Screen there is no reload, so
   * this is the only way to another sample.
   */
  const closeScore = React.useCallback(() => {
    latestLoad.current++;
    resetForNewScore();
    setOddVoiceOutputs([]);
    setRawFile("");
    setCustomVoicePerPart([]);
    setScoreLanguageState(undefined);
    setScoreVersesState(undefined);
    setImportNote(undefined);
    setReadingScore(null);
    setUploadError(null);
  }, [resetForNewScore]);
  const loadFile = React.useCallback(
    (file: File) => loadScore(file.name, openScoreFile(file)),
    [loadScore],
  );

  // Goes up with each Retry, so the generation effect asks again for parts whose voice failed.
  const [retryCount, setRetryCount] = React.useState(0);
  const retry = React.useCallback(() => {
    // After the singer failed to load, start it again; its parts are asked for again once it is ready.
    if (appLoadFailed) retryApp();
    else retryFailedVoices();
    setRetryCount((count) => count + 1);
  }, [appLoadFailed, retryApp, retryFailedVoices]);

  /** Sings the score in another language: every part without a language of its own is sung again by Sinsy. */
  const setScoreLanguage = React.useCallback((language: string) => {
    setScoreLanguageState({ language, guessed: false });
    setOddVoiceOutputs((parts) =>
      parts.map((part) =>
        part.lyricsLanguageOverride ? part : withLyricsLanguage(part, language),
      ),
    );
  }, []);

  /** Gives a part a language of its own, or with `undefined` the score's language again. */
  const setPartLanguage = React.useCallback(
    (splitIndex: number, language: string | undefined) => {
      if (!scoreLanguage) return;
      setOddVoiceOutputs((parts) =>
        parts.map((part, i) =>
          i === splitIndex
            ? withLyricsLanguage(
                part,
                language ?? scoreLanguage.language,
                language,
              )
            : part,
        ),
      );
    },
    [scoreLanguage],
  );

  /**
   * Sings a score with several verses another way: its parts are read again from the score, so lyrics the user edited go,
   * while voices, languages and the mix stay. The parts keep their audio until they are sung again.
   */
  const setScoreVerses = React.useCallback(
    async (choice: VerseChoice) => {
      const load = ++latestLoad.current;
      const result = await readScoreOffPage("score", rawFile, choice);
      // Another score was chosen meanwhile; or, never expected of a score that is open, it can't be read.
      if (load !== latestLoad.current || "error" in result) return;
      setScoreVersesState(result.verses);
      setOddVoiceOutputs((current) =>
        result.parts.map((part, i) => {
          const override = current[i]?.lyricsLanguageOverride;
          if (override) return withLyricsLanguage(part, override, override);
          return scoreLanguage && scoreLanguage.language !== part.lyricsLanguage
            ? withLyricsLanguage(part, scoreLanguage.language)
            : part;
        }),
      );
    },
    [rawFile, scoreLanguage],
  );

  // Synthesis runs in a web worker; generateAudioForPart skips parts whose input hasn't changed. A score can be listed
  // before the singer has loaded (a ?sample= link, score-loading-skeleton F.3): its parts are asked for once the
  // singer is ready, in order, rather than sent to a singer that is still starting or has failed to.
  React.useEffect(() => {
    if (isLoadingApp) return;
    forEach(oddVoiceOutputs, (oddVoiceOutput, i) => {
      const oddVoiceJson = oddVoiceOutput?.output;
      if (oddVoiceJson) {
        const voice = customVoicePerPart?.[i] ?? Voice.air;
        void generateAudioForPart(
          {
            oddVoiceJson,
            lyricNotes: lyricNotesFor(
              oddVoiceJson.lyrics,
              oddVoiceOutput.generatedLyrics,
              oddVoiceOutput.lyricNotes,
            ),
            uscore: oddVoiceOutput.uscore,
          },
          i,
          voice,
        ).then((result) => {
          // The voice failed: show the voice the part's audio still uses, not the one that failed.
          const voiceInUse =
            result.ok === false ? result.error.voiceInUse : undefined;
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
  }, [
    generateAudioForPart,
    customVoicePerPart,
    oddVoiceOutputs,
    retryCount,
    isLoadingApp,
  ]);

  const status = appStatus({
    isLoadingApp,
    appLoadFailed,
    isLoadingVoice,
    failedVoices,
    readingScore,
    partsTotal: oddVoiceOutputs.length,
    partsReady: filter(oddVoiceOutputs, (_, i) => !!audioOutputs[i]).length,
  });

  return {
    rawFile,
    loadScore,
    loadFile,
    closeScore,
    oddVoiceOutputs,
    setOddVoiceOutputs,
    audioOutputs,
    regeneratingParts,
    partErrors,
    /** Parts sung by oddvoices without their words' pronunciation, which couldn't be fetched. */
    pronunciationFailures,
    isLoadingApp,
    /** The singer failed to load; `retry` starts it again. */
    appLoadFailed,
    uploadError,
    setUploadError,
    /** The file name of the score being read, until its parts are listed; null otherwise. */
    readingScore,
    scoreVersion,
    resetForNewScore,
    retry,
    /** A failed part's Retry: requests its audio again. */
    retryPart,
    /** The pronunciation note's Retry: sings the part again, fetching its words' pronunciation. */
    retryPronunciation,
    customVoicePerPart,
    setCustomVoicePerPart,
    /** The score's lyrics language for Sinsy, and whether it is the app's guess. */
    scoreLanguage,
    setScoreLanguage,
    setPartLanguage,
    /** How a score with several verses is sung, and the other ways it can be; undefined for a score with one. */
    scoreVerses,
    setScoreVerses,
    /** The sentence that says what the app left out of the open song, if it left anything out. */
    importNote,
    status,
  };
};
