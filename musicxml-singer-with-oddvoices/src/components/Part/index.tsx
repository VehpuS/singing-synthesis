import React from "react";
import { Alert, Box, Button, Grid, Typography } from "@mui/material";

import { PartCurrentLyric } from "./PartCurrentLyric";
import { needsPronunciation } from "../../oddvoices/pronouncedLyrics";
import { ONE_ROW_MIN_WIDTH, PART_MIXER_CONTAINER, PartToggles, PartVolume } from "./PartMixer";
import { useLayout } from "../../layout/useLayout";
import { PartHeader } from "./PartHeader";
import { partLabels } from "./partLabels";
import { partStatus } from "./partStatus";
import { usePartMix } from "../../playback/usePartMix";
import { SplitParams } from "../../oddVoiceJSON";
import { OddVoiceJSON } from "../../oddVoiceJSON/oddVoiceHelpers";
import { Voice, voiceEngine } from "../../oddvoices/oddvoicesUtils";
import { MusicXmlLyricsEvent } from "../../musicXmlParsing/types";
import { VoiceSelect } from "./VoiceSelect";
import { PartMenu } from "./PartMenu";
import { LyricsDialog } from "./LyricsDialog";
import { type WordLanguages, sameWordLanguages } from "./wordLanguages";
import { ConversionDetailsDialog } from "./ConversionDetailsDialog";
import type { PartGenerationError } from "../App/useGenerateAudio";
import { type LyricsWord, type ScoreParts, shownLyrics, withEditedLyrics, wordsFollowLanguage } from "../App/readScore";
import { generationErrorText } from "./generationErrorText";
import { LanguageDialog } from "../LanguageDialog";
import { languageName } from "../LanguageDialog/languageNames";
import { partSectionId } from "./partSectionId";
import { colors, focusRingOffset, focusRingWidth, radii } from "../../theme";

// Rows wrap on the narrowest phones (320 px) rather than overflow.
const rowSx = {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 1,
} as const;

/** The one row of phone landscape and the desktop column (design Decision 2). */
const compactRowSx = {
    display: "flex",
    alignItems: "center",
    flexWrap: "nowrap",
    gap: 0.5,
    [`@container ${PART_MIXER_CONTAINER} (max-width: ${ONE_ROW_MIN_WIDTH - 0.02}px)`]: { flexWrap: "wrap", rowGap: 0.75 },
} as const;

export interface PartProps {
    output: OddVoiceJSON;
    splitParams: SplitParams;
    /** The score gives this part no words, so it is sung on "ah". */
    hasNoLyrics?: boolean;
    /** Some of the score's words are written in letters oddvoices cannot read, so its voices sing them on "ah". */
    hasNonLatinLyrics?: boolean;
    /**
     * The part's audio was sung by an oddvoices voice without its non-English words' pronunciation, which couldn't be
     * fetched, so it sang them as written (oddvoices-other-scripts, design Decision 4).
     */
    pronunciationFailed?: boolean;
    /** Sings the part again, fetching its words' pronunciation (the pronunciation note's Retry). */
    onRetryPronunciation?: () => void;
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
    /** The part's Sinsy input (uscore text), shown in the conversion details. */
    uscore?: string;
    /** How many syllables Sinsy sings in the part, for the hint in "Edit lyrics" when the part's voice is Sinsy. */
    sinsySyllableCount?: number;
    /** The lyrics the score gave the part, for "Restore generated lyrics". */
    generatedLyrics?: string;
    /** The score's own syllables in a language other than English, shown in "Edit lyrics" when Sinsy sings the part. */
    sinsyScoreLyrics?: string;
    /** The language Sinsy sings the part's lyrics in. */
    lyricsLanguage?: string;
    /** Set when the part has a language of its own instead of the score's. */
    lyricsLanguageOverride?: string;
    /** The score's lyrics language, which the part follows unless it has its own. */
    scoreLanguage?: string;
    /** Languages the user chose for single syllables in "Edit lyrics" (sinsy-languages 5.5). */
    wordLanguageOverrides?: WordLanguages;
    /** The words of lyrics with their languages, for the word list in "Edit lyrics" while Sinsy sings the part. */
    lyricsWordsOf?: (lyrics: string, wordLanguages: WordLanguages) => LyricsWord[];
    /** Gives the part a language of its own, or with `undefined` the score's again (sinsy-languages 5.2). */
    onChangeLanguage?: (language: string | undefined) => void;
    customVoiceForPart?: Voice;
    setCustomVoicePerPart: React.Dispatch<React.SetStateAction<Array<Voice | undefined>>>;
    setOddVoiceOutputs: React.Dispatch<React.SetStateAction<ScoreParts>>;
}

export const Part: React.FC<PartProps> = ({
    customVoiceForPart,
    output,
    splitParams,
    hasNoLyrics,
    hasNonLatinLyrics,
    pronunciationFailed,
    onRetryPronunciation,
    audioOutput,
    generationError,
    regenerating,
    onRetry,
    splitIndex,
    debugInfo,
    uscore,
    sinsySyllableCount,
    generatedLyrics,
    sinsyScoreLyrics,
    lyricsEvents,
    lyricsLanguage,
    lyricsLanguageOverride,
    scoreLanguage,
    wordLanguageOverrides,
    lyricsWordsOf,
    onChangeLanguage,
    setCustomVoicePerPart,
    setOddVoiceOutputs,
}) => {
    const labels = partLabels(splitParams);
    const partLabel = labels.label;
    const { mix, anySoloed } = usePartMix(splitIndex);
    const status = partStatus({
        hasAudio: !!audioOutput,
        regenerating,
        failed: !!generationError,
        mix,
        anySoloed,
    });
    const headingId = `${partSectionId(splitIndex)}-heading`;
    const portrait = useLayout() === "portrait";
    const [lyricsOpen, setLyricsOpen] = React.useState(false);
    const [detailsOpen, setDetailsOpen] = React.useState(false);
    const [languageOpen, setLanguageOpen] = React.useState(false);
    const menuButtonRef = React.useRef<HTMLButtonElement>(null);
    const sungBySinsy = voiceEngine(customVoiceForPart ?? Voice.air) === "sinsy";
    // oddvoices pronounces the part's non-English words from eSpeak's phonemes (oddvoices-other-scripts).
    const pronounced = !sungBySinsy && !hasNoLyrics && Boolean(uscore && needsPronunciation(uscore));
    // Where the lyrics language matters to the part's voice: Sinsy, or oddvoices pronouncing non-English words.
    const followsLanguage = wordsFollowLanguage(
        { uscore: uscore ?? "", lyricsLanguageOverride, wordLanguageOverrides },
        customVoiceForPart ?? Voice.air
    );
    // A part sung in another language shows the score's own syllables: the oddvoices lyrics keep only a to z.
    const { lyrics: lyricsShown, scoreLyrics: scoreLyricsShown } = shownLyrics(
        { output, generatedLyrics, sinsyScoreLyrics },
        followsLanguage
    );
    const saveLyrics = (lyrics: string, wordLanguages?: WordLanguages) => {
        const wordsChanged = wordLanguages !== undefined && !sameWordLanguages(wordLanguages, wordLanguageOverrides);
        if (lyrics && (lyrics !== lyricsShown || wordsChanged)) {
            setOddVoiceOutputs((prev) => {
                const next = [...prev];
                next[splitIndex] = withEditedLyrics(next[splitIndex], lyrics, wordLanguages);
                return next;
            });
        }
        setLyricsOpen(false);
    };
    const menu = (
        <PartMenu
            partLabel={partLabel}
            output={output}
            splitParams={splitParams}
            audioOutput={audioOutput}
            ready={status.state === "ready"}
            onEditLyrics={() => setLyricsOpen(true)}
            onShowDetails={() => setDetailsOpen(true)}
            // A part's own language only matters while Sinsy sings it, or oddvoices pronounces its words.
            lyricsLanguageLabel={
                followsLanguage && lyricsLanguage && onChangeLanguage
                    ? lyricsLanguageOverride
                        ? languageName(lyricsLanguage)
                        : `${languageName(lyricsLanguage)}, as the score`
                    : undefined
            }
            onChangeLanguage={() => setLanguageOpen(true)}
            buttonRef={menuButtonRef}
        />
    );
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
            // For the browser tests: generating, failed, regenerating or ready.
            data-part-state={status.state}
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
            <Box
                data-part-mixer
                // The one row adapts to the card's own width (container queries), not the viewport's. A size container
                // has no content width of its own, so it takes the card's width outright: in the card's wrapping column
                // Chromium would otherwise size it from the header and lyric alone.
                sx={{
                    display: "grid",
                    gap: 0.75,
                    width: "100%",
                    containerType: "inline-size",
                    containerName: PART_MIXER_CONTAINER,
                }}
            >
                {portrait ? (
                    <>
                        <Box sx={rowSx}>
                            <PartToggles {...mixerProps} />
                            <Box sx={{ flexGrow: 1 }} />
                            {voiceSelect}
                            {menu}
                        </Box>
                        <Box sx={rowSx}>
                            <PartVolume {...mixerProps} />
                        </Box>
                    </>
                ) : (
                    // One row that does not wrap, so More never ends up alone on a second line: the slider takes
                    // what is left, and on a card too narrow for it, it moves to a row of its own.
                    <Box sx={compactRowSx}>
                        <PartToggles {...mixerProps} compact />
                        <PartVolume {...mixerProps} compact />
                        {voiceSelect}
                        {menu}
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
            {pronounced && pronunciationFailed && (
                <Alert
                    severity="warning"
                    action={
                        onRetryPronunciation && (
                            <Button
                                color="inherit"
                                aria-label={`Retry pronunciation for ${partLabel}`}
                                onClick={onRetryPronunciation}
                            >
                                Retry
                            </Button>
                        )
                    }
                >
                    This voice couldn&rsquo;t load how to pronounce this part&rsquo;s words, so it sings them as written,
                    or on &ldquo;ah&rdquo; where they aren&rsquo;t in English letters.
                </Alert>
            )}
            {/* Every voice sings every language, so neither note suggests another voice (keep-voice-every-language). */}
            {pronounced && !pronunciationFailed && (
                <Typography variant="body2" color="text.secondary">
                    This voice sings this part&rsquo;s words with English sounds, so some come out approximate.
                </Typography>
            )}
            {hasNonLatinLyrics && !hasNoLyrics && !sungBySinsy && !pronounced && (
                <Typography variant="body2" color="text.secondary">
                    This part&rsquo;s words aren&rsquo;t in English letters, so this voice sings them on &ldquo;ah&rdquo;.
                    Choose their language with Lyrics language in the part&rsquo;s menu.
                </Typography>
            )}
            {hasNoLyrics && (
                <Typography variant="body2" color="text.secondary">
                    This part has no lyrics in the score, so it is sung on &ldquo;ah&rdquo;.
                </Typography>
            )}
            <LyricsDialog
                open={lyricsOpen}
                partLabel={partLabel}
                lyrics={lyricsShown}
                generatedLyrics={scoreLyricsShown}
                syllableCount={followsLanguage ? sinsySyllableCount : undefined}
                wordsOf={followsLanguage ? lyricsWordsOf : undefined}
                wordLanguages={wordLanguageOverrides}
                onSave={saveLyrics}
                onClose={() => setLyricsOpen(false)}
                returnFocusTo={menuButtonRef}
            />
            {onChangeLanguage && (
                <LanguageDialog
                    open={languageOpen}
                    title={`Lyrics language: ${partLabel}`}
                    value={lyricsLanguageOverride}
                    scoreLanguage={scoreLanguage}
                    onChoose={(language) => {
                        setLanguageOpen(false);
                        if (language !== lyricsLanguageOverride) onChangeLanguage(language);
                    }}
                    onClose={() => setLanguageOpen(false)}
                    returnFocusTo={menuButtonRef}
                />
            )}
            <ConversionDetailsDialog
                open={detailsOpen}
                partLabel={partLabel}
                events={output.events}
                sinsyInput={uscore}
                debugInfo={debugInfo}
                onClose={() => setDetailsOpen(false)}
                returnFocusTo={menuButtonRef}
            />
        </Grid>
    );
};
