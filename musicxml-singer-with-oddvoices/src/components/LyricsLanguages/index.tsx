import React from "react";
import {
    Box,
    Button,
    Dialog,
    DialogTitle,
    IconButton,
    ListItemText,
    List,
    ListItem,
    ListItemButton,
    MenuItem,
    TextField,
    Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";

import { useLayout } from "../../layout/useLayout";
import {
    type LanguageChange,
    type LyricsLanguages,
    type PartRef,
    type Target,
    choicesInside,
    choose,
    clearChoices,
} from "../../lyricsLanguages";
import { visuallyHidden } from "../../theme";
import { type ScoreParts, partRef, wordsOfPart } from "../App/readScore";
import { LanguageDialog } from "../LanguageDialog";
import { languageName } from "../LanguageDialog/languageNames";
import { partLabels } from "../Part/partLabels";
import { type Choice, type PartsChoice, SelectionPanel } from "./SelectionPanel";
import { WordsByBar } from "./WordsByBar";
import {
    type Selection,
    extended,
    isWordSelected,
    partsWithSameWords,
    placeOf,
    pressed,
    selectionOf,
    selectionOfBars,
    wordsOfChange,
    writtenWords,
} from "./selection";
import { type ScoreNames, placeLabel, partsLabel } from "./wording";

export interface LyricsLanguagesDialogProps {
    open: boolean;
    /** The part whose words are shown at first. */
    initialPart: number;
    parts: ScoreParts;
    /** Each bar's printed number. */
    bars: readonly string[];
    /** Every verse the score has, those not sung now too; absent for a score with one. */
    verses?: readonly number[];
    languages: LyricsLanguages;
    /** The language the app guessed for the song, for going back to it. */
    guessedLanguage: string;
    /** Has the score sung in the languages chosen. */
    onDone: (languages: LyricsLanguages) => void;
    onClose: () => void;
    /** Where focus goes when the dialog has closed: the control that opened it. */
    returnFocusTo?: React.RefObject<HTMLElement>;
}

/** The languages offered at once for a selection, before the whole list. */
const MOST_OFFERED = 5;

interface Message {
    text: string;
    /** Smaller choices that were left as they are, and the language they could take on. */
    inside?: { target: Target; language: string };
}

/**
 * Chooses the languages a score's words are sung in (align-lyrics-languages, design Decision 2): select bars or words of
 * a part, say whom it is for, and pick a language. The changes are listed, and nothing is sung again until Done. Fills
 * the screen on phones, with the selection's controls in reach at the bottom, or beside the words on a phone's side.
 */
export const LyricsLanguagesDialog: React.FC<LyricsLanguagesDialogProps> = (props) => {
    const { open, onClose, returnFocusTo } = props;
    const layout = useLayout();
    const titleId = React.useId();
    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullScreen={layout !== "desktop"}
            fullWidth
            maxWidth="md"
            aria-labelledby={titleId}
            disableRestoreFocus
            TransitionProps={{ onExited: () => returnFocusTo?.current?.focus() }}
            PaperProps={{ sx: layout === "desktop" ? { height: "min(760px, 90vh)" } : {} }}
        >
            {/* A fresh start with each opening. */}
            <LyricsLanguagesForm {...props} titleId={titleId} />
        </Dialog>
    );
};

const LyricsLanguagesForm: React.FC<LyricsLanguagesDialogProps & { titleId: string }> = ({
    initialPart,
    parts,
    bars,
    verses: scoreVerses,
    languages: given,
    guessedLanguage,
    onDone,
    onClose,
    titleId,
}) => {
    const layout = useLayout();
    const [languages, setLanguages] = React.useState(given);
    const [past, setPast] = React.useState<LyricsLanguages[]>([]);
    const [partIndex, setPartIndex] = React.useState(initialPart);
    const [chosenVerse, setChosenVerse] = React.useState<number>();
    const [selection, setSelection] = React.useState<Selection>();
    // For bars, every part and verse at first; for words, those they are in.
    const [forParts, setForParts] = React.useState<PartsChoice>("all");
    // The parts of a change picked from the list, where they are several but not all.
    const [listedParts, setListedParts] = React.useState<PartRef[]>();
    const [forVerses, setForVerses] = React.useState<"one" | "every">("every");
    const [message, setMessage] = React.useState<Message>();
    const [picking, setPicking] = React.useState<"song" | "selection">();
    const pickerButtonRef = React.useRef<HTMLElement | null>(null);
    const songButtonRef = React.useRef<HTMLButtonElement>(null);
    const wordsRef = React.useRef<HTMLDivElement>(null);

    const names = React.useMemo<ScoreNames>(
        () => ({
            bars,
            parts: parts.map(({ splitParams }) => ({
                ref: partRef(splitParams),
                label: partLabels(splitParams).label,
            })),
        }),
        [bars, parts]
    );
    const wordsByPart = React.useMemo(
        () => parts.map((part) => writtenWords(wordsOfPart(part, languages))),
        [parts, languages]
    );
    const sungVerses = React.useMemo(
        () => [...new Set(wordsByPart.flat().map(({ verse }) => verse))].sort((a, b) => a - b),
        [wordsByPart]
    );
    // A choice for one verse has to say so even while it is the only one sung.
    const verses = [...new Set([...sungVerses, ...(scoreVerses ?? [])])].sort((a, b) => a - b);
    // The verse the part starts in at first: a score can be sung from its second verse.
    const verse =
        sungVerses.find((sung) => sung === chosenVerse) ?? wordsByPart[partIndex][0]?.verse ?? sungVerses[0] ?? 1;
    const shape = { parts: names.parts.map(({ ref }) => ref), verses };
    const words = React.useMemo(
        () => wordsByPart[partIndex].filter((word) => word.verse === verse),
        [wordsByPart, partIndex, verse]
    );
    const partLabel = names.parts[partIndex].label;

    const change = (next: LyricsLanguages, said: Message) => {
        setPast((before) => [...before, languages]);
        setLanguages(next);
        setMessage(said);
    };

    const select = (next: Selection | undefined) => {
        setSelection(next);
        setMessage(undefined);
        setListedParts(undefined);
        if (next && (next.kind !== selection?.kind || forParts === "listed")) {
            setForParts(next.kind === "bars" ? "all" : "these");
            setForVerses(next.kind === "bars" ? "every" : "one");
        }
    };

    const place = selection && placeOf(selection, bars.length);
    const sameWords =
        selection?.kind === "words" ? partsWithSameWords(parts, wordsByPart, partIndex, selection, verse) : [];
    const target: Target | undefined = place && {
        place,
        ...(forParts === "these"
            ? { parts: [names.parts[partIndex].ref] }
            : forParts === "listed"
              ? { parts: listedParts }
              : place.kind === "words" && sameWords.length < parts.length
                ? { parts: sameWords.map((i) => names.parts[i].ref) }
                : {}),
        ...(forVerses === "one" && verses.length > 1 ? { verse } : {}),
    };
    const selectedTexts = selection
        ? words.filter((word) => isWordSelected(selection, word)).map(({ text }) => text)
        : [];
    const isWholeSong = place?.kind === "part" && !target?.parts && target?.verse === undefined;
    const title = isWholeSong ? "Whole song" : place ? placeLabel({ place }, bars, selectedTexts) : "";

    const sing = (wanted: Target, language: string, name: string) => {
        const inside = choicesInside(languages, wanted, language, shape);
        change(choose(languages, wanted, language, shape), {
            text:
                `${name}: ${languageName(language)}.` +
                (inside.length
                    ? inside.length === 1
                        ? " One choice inside keeps its language."
                        : ` ${inside.length} choices inside keep their languages.`
                    : ""),
            ...(inside.length ? { inside: { target: wanted, language } } : {}),
        });
        setSelection(undefined);
        // The panel that was pressed is gone.
        wordsRef.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus();
    };
    const cleared: LyricsLanguages | undefined = target && {
        ...clearChoices(languages, target, shape),
        ...(isWholeSong ? { song: { language: guessedLanguage, guessed: true } } : {}),
    };
    const canClear = Boolean(cleared && JSON.stringify(cleared) !== JSON.stringify(languages));
    const clear = () => {
        if (!cleared) return;
        change(cleared, { text: `${title}: automatic.` });
        setSelection(undefined);
        wordsRef.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus();
    };
    const remove = (gone: LanguageChange) => {
        change(
            { ...languages, changes: languages.changes.filter((kept) => kept !== gone) },
            { text: `${languageName(gone.language)} removed from ${changeLabel(gone)}.` }
        );
        songButtonRef.current?.focus();
    };
    const changeLabel = (listed: LanguageChange) => placeLabel(listed, bars, wordsOfChange(listed, parts, wordsByPart));

    /** Selects a change's place again, in a part and verse that it is for. */
    const show = (listed: LanguageChange) => {
        const isFor = (i: number) => !listed.parts || partsLabelOf(listed).includes(names.parts[i].label);
        if (!isFor(partIndex))
            setPartIndex(
                Math.max(
                    names.parts.findIndex((_, i) => isFor(i)),
                    0
                )
            );
        if (listed.verse !== undefined) setChosenVerse(listed.verse);
        setSelection(selectionOf(listed, bars.length));
        setForParts(!listed.parts ? "all" : listed.parts.length === 1 ? "these" : "listed");
        setListedParts(listed.parts && listed.parts.length > 1 ? listed.parts : undefined);
        setForVerses(listed.verse === undefined ? "every" : "one");
        setMessage(undefined);
    };
    const partsLabelOf = (listed: LanguageChange) => partsLabel(listed, names);

    // Languages the song has already, the likeliest to be picked again.
    const offered = [
        ...new Set([
            languages.song.language,
            ...languages.changes.map(({ language }) => language),
            ...words.flatMap(({ language }) => (language ? [language] : [])),
            guessedLanguage,
        ]),
    ].slice(0, MOST_OFFERED);

    const song = (
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 1.5 }}>
            <Typography variant="body2">Song sung in</Typography>
            <Button
                ref={songButtonRef}
                variant="outlined"
                aria-label={`Song sung in ${languageName(languages.song.language)}. Change`}
                onClick={(event) => {
                    pickerButtonRef.current = event.currentTarget;
                    setPicking("song");
                }}
            >
                {languageName(languages.song.language)}
            </Button>
            {languages.song.guessed && (
                <Typography variant="body2" color="text.secondary">
                    guessed from the lyrics
                </Typography>
            )}
        </Box>
    );
    const changesId = `${titleId}-changes`;
    const changes = (
        <Box component="section" aria-labelledby={changesId}>
            <Typography id={changesId} component="h3" variant="subtitle2">
                Changes
            </Typography>
            {languages.changes.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                    None yet. Select bars or words to sing them in another language.
                </Typography>
            ) : (
                <List disablePadding aria-labelledby={changesId}>
                    {languages.changes.map((listed, i) => {
                        const label = changeLabel(listed);
                        const isForVerse = listed.verse !== undefined && verses.length > 1;
                        return (
                            <ListItem
                                key={i}
                                disablePadding
                                divider
                                secondaryAction={
                                    <IconButton
                                        edge="end"
                                        aria-label={`Remove ${languageName(listed.language)}, ${label}`}
                                        onClick={() => remove(listed)}
                                    >
                                        <CloseIcon />
                                    </IconButton>
                                }
                            >
                                <ListItemButton onClick={() => show(listed)} sx={{ minHeight: 48, paddingInline: 1 }}>
                                    <ListItemText
                                        primary={languageName(listed.language)}
                                        secondary={[
                                            label,
                                            partsLabelOf(listed),
                                            ...(isForVerse ? [`Verse ${listed.verse}`] : []),
                                        ].join(" · ")}
                                        secondaryTypographyProps={{ dir: "auto" }}
                                    />
                                </ListItemButton>
                            </ListItem>
                        );
                    })}
                </List>
            )}
        </Box>
    );

    const lyrics = (
        <Box sx={{ display: "grid", gap: 1.5, alignContent: "start" }}>
            <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
                {parts.length > 1 && (
                    <TextField
                        select
                        size="small"
                        label="Lyrics of"
                        value={partIndex}
                        onChange={(event) => {
                            setPartIndex(Number(event.target.value));
                            if (selection?.kind === "words") setSelection(undefined);
                        }}
                        SelectProps={{ MenuProps: { MenuListProps: { "aria-label": "Lyrics of" } } }}
                        sx={{ minWidth: 120, maxWidth: "100%", "& .MuiInputBase-root": { minHeight: 44 } }}
                    >
                        {names.parts.map(({ label }, i) => (
                            <MenuItem key={i} value={i}>
                                {label}
                            </MenuItem>
                        ))}
                    </TextField>
                )}
                {sungVerses.length > 1 && (
                    <TextField
                        select
                        size="small"
                        label="Verse"
                        value={verse}
                        onChange={(event) => {
                            setChosenVerse(Number(event.target.value));
                            if (selection?.kind === "words") setSelection(undefined);
                        }}
                        sx={{ minWidth: 76, "& .MuiInputBase-root": { minHeight: 44 } }}
                    >
                        {sungVerses.map((number) => (
                            <MenuItem key={number} value={number}>
                                {number}
                            </MenuItem>
                        ))}
                    </TextField>
                )}
                <BarRange bars={bars} selection={selection} onSelect={select} />
                <Button onClick={() => select(selectionOfBars(0, bars.length - 1))}>Select all</Button>
            </Box>
            <div ref={wordsRef}>
                {words.length ? (
                    <WordsByBar
                        words={words}
                        bars={bars}
                        songLanguage={languages.song.language}
                        selection={selection}
                        onPress={(kind, at, extend) =>
                            select(
                                extend && selection?.kind === kind
                                    ? { ...extended(selection, at), isOpen: false }
                                    : pressed(selection, kind, at)
                            )
                        }
                    />
                ) : (
                    <Typography variant="body2" color="text.secondary">
                        {partLabel} has no lyrics in the score.
                    </Typography>
                )}
            </div>
        </Box>
    );

    const onlyThisPart = { value: "these" as const, label: `${partLabel} only` };
    const partChoices: Array<Choice<PartsChoice>> = [
        ...(place?.kind === "words"
            ? [
                  onlyThisPart,
                  ...(sameWords.length > 1 ? [{ value: "all" as const, label: "Same words in every part" }] : []),
              ]
            : [{ value: "all" as const, label: "All parts" }, ...(parts.length > 1 ? [onlyThisPart] : [])]),
        ...(listedParts ? [{ value: "listed" as const, label: partsLabel({ parts: listedParts }, names) }] : []),
    ];
    const panel = selection && (
        <SelectionPanel
            title={title}
            parts={partChoices}
            partsValue={forParts}
            onParts={setForParts}
            verses={
                verses.length > 1
                    ? [
                          { value: "every", label: verses.length === 2 ? "Both verses" : "Every verse" },
                          { value: "one", label: `Verse ${verse} only` },
                      ]
                    : []
            }
            versesValue={forVerses}
            onVerses={setForVerses}
            languages={offered}
            onLanguage={(language) => target && sing(target, language, title)}
            onOther={(event) => {
                pickerButtonRef.current = event.currentTarget;
                setPicking("selection");
            }}
            onAutomatic={canClear ? clear : undefined}
            onClear={() => {
                setSelection(undefined);
                wordsRef.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus();
            }}
        />
    );
    const said = (
        <Box
            sx={{
                // Its message is said when the selection's panel is there too, or beside the words.
                ...(selection ? visuallyHidden : {}),
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 1,
                minHeight: 44,
            }}
        >
            <Typography role="status" variant="body2" color="text.secondary">
                {message?.text ?? "Press a bar’s number or a word, then another to take in what is between."}
            </Typography>
            {!selection && message?.inside && (
                <Button
                    onClick={() => {
                        const { target: wanted, language } = message.inside!;
                        const inside = choicesInside(languages, wanted, language, shape);
                        change(
                            { ...languages, changes: languages.changes.filter((kept) => !inside.includes(kept)) },
                            { text: `Everything there is sung in ${languageName(language)}.` }
                        );
                    }}
                >
                    Change them too
                </Button>
            )}
            {!selection && past.length > 0 && (
                <Button
                    onClick={() => {
                        setLanguages(past[past.length - 1]);
                        setPast(past.slice(0, -1));
                        setMessage({ text: "Undone." });
                        wordsRef.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus();
                    }}
                >
                    Undo
                </Button>
            )}
        </Box>
    );

    const column = { overflowY: "auto", minHeight: 0, minWidth: 0, padding: 2 } as const;
    const isBeside = layout === "landscape" && Boolean(selection);
    return (
        <>
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    paddingInline: 2,
                    paddingBlock: 0.75,
                    borderBottom: 1,
                    borderColor: "divider",
                    flexWrap: "wrap",
                }}
            >
                <DialogTitle id={titleId} sx={{ flexGrow: 1, padding: 0 }}>
                    Lyrics languages
                </DialogTitle>
                <Button onClick={onClose}>Cancel</Button>
                <Button
                    variant="contained"
                    onClick={() => {
                        if (JSON.stringify(languages) !== JSON.stringify(given)) onDone(languages);
                        onClose();
                    }}
                >
                    Done
                </Button>
            </Box>
            {layout === "portrait" ? (
                <Box sx={{ ...column, flexGrow: 1, display: "grid", gap: 2, alignContent: "start" }}>
                    {song}
                    {changes}
                    {lyrics}
                </Box>
            ) : (
                <Box
                    sx={{
                        flexGrow: 1,
                        minHeight: 0,
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1.6fr) minmax(0, 1fr)",
                        gridTemplateRows: "minmax(0, 1fr)",
                    }}
                >
                    <Box sx={column}>{lyrics}</Box>
                    <Box
                        sx={{
                            ...column,
                            display: "grid",
                            gap: 2,
                            alignContent: "start",
                            borderInlineStart: 1,
                            borderColor: "divider",
                        }}
                    >
                        {isBeside ? (
                            panel
                        ) : (
                            <>
                                {song}
                                {changes}
                            </>
                        )}
                    </Box>
                </Box>
            )}
            <Box
                sx={{
                    flexShrink: 0,
                    maxHeight: "55%",
                    overflowY: "auto",
                    ...(isBeside ? {} : { paddingInline: 2, paddingBlock: 1, borderTop: 1, borderColor: "divider" }),
                }}
            >
                {!isBeside && panel}
                {said}
            </Box>
            <LanguageDialog
                open={picking !== undefined}
                title={picking === "song" ? "Song’s language" : `Sing in: ${title}`}
                value={picking === "song" ? languages.song.language : undefined}
                onChoose={(language) => {
                    // The button that opened the list goes with the selection's panel.
                    if (picking === "selection") {
                        pickerButtonRef.current =
                            wordsRef.current?.querySelector<HTMLElement>("[tabindex='0']") ?? null;
                    }
                    setPicking(undefined);
                    if (picking === "song") {
                        change(choose(languages, { place: { kind: "part" } }, language, shape), {
                            text: `The song is sung in ${languageName(language)}.`,
                        });
                    } else if (target) sing(target, language, title);
                }}
                onClose={() => setPicking(undefined)}
                returnFocusTo={pickerButtonRef as React.RefObject<HTMLElement>}
            />
        </>
    );
};

/** The selected bars as two numbers to type: the quickest way in a long score. */
const BarRange: React.FC<{
    bars: readonly string[];
    selection?: Selection;
    onSelect: (selection: Selection | undefined) => void;
}> = ({ bars, selection, onSelect }) => {
    const shownFrom = selection ? (bars[selection.from.bar] ?? "") : "";
    const shownTo = selection ? (bars[selection.to.bar] ?? "") : "";
    const [from, setFrom] = React.useState(shownFrom);
    const [to, setTo] = React.useState(shownTo);
    // Said once both are typed, not while a number is half there.
    const [isChecked, setIsChecked] = React.useState(false);
    React.useEffect(() => {
        setFrom(shownFrom);
        setTo(shownTo);
        setIsChecked(false);
    }, [shownFrom, shownTo]);
    const isUnknown = (number: string) => Boolean(number.trim()) && !bars.includes(number.trim());
    const commit = () => {
        setIsChecked(true);
        const typed = [from, to].map((number) => number.trim()).filter(Boolean);
        if ((from === shownFrom && to === shownTo) || !typed.length || typed.some(isUnknown)) return;
        const chosen = typed.map((number) => bars.indexOf(number));
        onSelect(selectionOfBars(Math.min(...chosen), Math.max(...chosen)));
    };
    const field = (label: string, value: string, onChange: (value: string) => void) => (
        <TextField
            size="small"
            label={label}
            value={value}
            error={isChecked && isUnknown(value)}
            helperText={isChecked && isUnknown(value) ? `No bar ${value.trim()}` : undefined}
            onChange={(event) => {
                setIsChecked(false);
                onChange(event.target.value);
            }}
            onKeyDown={(event) => {
                if (event.key === "Enter") commit();
            }}
            // The label is too long to sit in the field.
            InputLabelProps={{ shrink: true }}
            inputProps={{ inputMode: "numeric", autoComplete: "off" }}
            sx={{ width: 92, "& .MuiInputBase-root": { minHeight: 44 } }}
        />
    );
    return (
        <Box
            role="group"
            aria-label="Bars"
            // From one field to the other isn't done yet.
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) commit();
            }}
            sx={{ display: "flex", gap: 1 }}
        >
            {field("From bar", from, setFrom)}
            {field("To bar", to, setTo)}
        </Box>
    );
};
