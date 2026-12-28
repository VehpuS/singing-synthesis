# Design: one way to choose lyrics languages

MuseScore's side was read in its source at 4.7.8 on Dec 28 and not tried yet; task 3.1 tries it before anything is built on it.

## Decision 1: a song language and a list of changes

```ts
interface LyricsLanguages {
    song: { language: string; guessed: boolean };
    changes: LanguageChange[];
}
interface LanguageChange {
    language: string;
    /** Undefined: every part, parts added later too. */
    parts?: PartRef[];
    /** Undefined: every verse. */
    verse?: number;
    place: { kind: "part" } | { kind: "bars" | "words"; from: ScorePosition; to: ScorePosition };
}
```

A `ScorePosition` is a bar as written and a place in it. Today's choices are kept by the syllable's number in the order sung (`wordLanguageOverrides`). Positions as written are better for three reasons: a repeat needs one choice, another way through the verses keeps it, and MuseScore knows the same positions. When the user edits the words, a place keeps its language.

Which one a syllable takes:

1. words, then bars, then a whole part, then the song
2. at the same size: named parts before every part, then a named verse before every verse, then the later choice
3. a word in another writing system than its bars', part's or song's language keeps that system's language, as `wordLanguage` does now; only a choice of words overrides that. The same goes for `xml:lang`.

A new choice cuts the older ones of its own size out of its place (bars 5 to 6 out of 1 to 8 leaves 1 to 4 and 7 to 8), so the list never holds two for one place. Choices of words inside newly chosen bars stay, and the message says so and offers "Change them too".

- *Marks that hold until the next one, like tempo marks:* a word needs two, and removing one changes the music after it.
- *The latest choice always wins:* bars chosen in bulk would silently undo single words.

## Decision 2: the app's dialog

One dialog, opened from the line above the parts, and from a part's More actions menu (with that part's words). Edit lyrics no longer lists words; it says where their languages are. It doesn't open the dialog itself, since the words being edited there aren't in the score until Save.

- **Words by bar.** Pressing a bar's number selects the bar, pressing a word selects the word, and a second press takes in everything between. "Bars … to …" does the same by typing. "Select all" with one part is that part's own language, so it needs no control of its own.
- **For** says which parts: every part at first for bars, only this part at first for words. For words, "Same words in every part" takes the parts that have those words at that place. With several verses there is a second choice, every verse or the one shown.
- **Sing in** has the languages the song already has (five at most), then Other (the list with its search, as now) and Automatic, which takes choices away and is unavailable where there are none.
- **Changes** lists each change. Pressing one selects its place again; ✕ removes it.
- A language is written out wherever it differs from the song's, never shown by colour alone.
- Nothing is sung again until **Done**, so several changes cost one regeneration.

Layouts: phone portrait is full screen, one column, with the selection's controls at the bottom edge. Phone landscape is full screen, with the words on the left and the controls on the right. Desktop is a dialog of two columns.

Keyboard and screen reader: bars and words are toggle buttons in a labelled group per bar, reached with one Tab stop, the arrow keys and Home and End; Shift with an arrow extends. A word's name gives the word, its bar and its language. A status line says what a choice did.

## Decision 3: the panel in MuseScore

A window of the add-on (QML, `pluginType: "dialog"`), with MuseScore's own controls. In 4.7.8 such a window stays above the score without blocking it (`ExtensionViewerDialog.qml`, `alwaysAboveApp`; `DEFAULT_MODAL` is false), and the plugin API gives it the selection: the bars and staves of a range, or the lyrics that are clicked. It follows the selection about five times a second while it is open.

It opens from the Plugins menu, from a shortcut the user sets there, and from a button in a voice's window.

Tried in MuseScore 4.7.8 on Linux: it stays beside the score, follows a range, a word and several words, and works by keyboard alone. What was found there:

- MuseScore opens a second panel if it is asked twice, and closing one from the other closes both. So a panel that finds an open one closes itself and has that one come to the front.
- `measure.no` counts from 0 with the bar's offset in it, though the API's documentation says from 1. The panel shows the printed number, and 0 for a pickup bar, as a MusicXML export and the app do.
- A selection made by an add-on is only drawn after `endCmd`.
- A part's own tab has only that part's music, so the panel says to go to the score's tab.

- *In each voice's window:* languages are for the whole score, so four windows would show the same list. VSTGUI has no list with a search and nothing for a screen reader, and the user would rather not depend on that window ("I would also prefer not to rely on an external window to select the voice").
- *Words by bar in the panel, as in the app:* the score is there already.

Choices are sung at once, since only the phrases they touch are sung again.

## Decision 4: saved in the score's properties

One property (`scoreSingerLanguages`, JSON with a version) set with the plugin API's `setMetaTag`. MuseScore saves it in the file, shows it under File → Project properties, and writes it into a MusicXML export as `miscellaneous-field`. The app reads it from both. It never shows on the page.

- **Not undone by Undo:** `setMetaTag` is outside MuseScore's undo, and doesn't mark the score as changed. So the panel has its own Undo. For MuseScore to ask for a save, the panel hides and shows an element again in one command, which leaves the score as it was and one more step in MuseScore's Undo.
- **Bars that are added or deleted:** the add-on compares the bars with those of its last pass and moves the places along, and back again when MuseScore undoes it. Without the add-on running they stay at their old numbers.
- *In each voice's saved state:* the copies would have to agree, and a MusicXML export has none of them.
- *Hidden texts in the score:* they move with the music and can be undone, but they fill the user's score with marks, and show in the editor.

A property that can't be read counts as none.

## Decision 5: shared code

The model, its rules and its JSON are one module in `src/lyricsLanguages/`, used by the app and, bundled for QuickJS, by the plugin's singer. The panel only selects, lists and writes; it gets the rules from the same module, bundled for QML. Unit tests hold the rules once.

## Risks

- A file whose bars were changed without the add-on has changes at the wrong bars. The list shows where each is, and pressing it selects the place.
- What emulation can't show: dragging and pressing on real phones, VoiceOver and TalkBack in the words, and the panel on a Mac beside the user's own scores and sounds.
