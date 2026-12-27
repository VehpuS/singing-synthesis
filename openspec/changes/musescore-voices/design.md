# Design: the voices as a sound in MuseScore

What MuseScore does was read in its source at 4.7.8 and on its main branch, and tried in 4.7.8 (Dec 27).

## Decision 1: a VST3 instrument

MuseScore can take a sound from outside in three ways:

| Way | Lyrics reach it | Beside other sounds |
|---|---|---|
| Its sound library, one C library that it looks up by name | Yes | No: MuseScore loads only one |
| **A VST3 instrument** | No, notes only, so they need another way in (Decision 2) | Yes |
| A SoundFont | No | Yes, but it can only sing "ah" |

The first version was a sound library. On the user's Mac it took the place of the one that was there: "I want additional voices, not for them to be replaced". A second one loaded the other library beside itself, and that library's own protection check refused to run that way. A check like that is an answer, so that route is closed.

A VST3 instrument is a published interface. MuseScore loads any number of them, has them in the mixer, in playback and in exports, and keeps their settings in the score.

## Decision 2: an add-on hands over the score

The user asked to be certain about live lyrics: "make sure you are absolutely certain we can't pass live lyrics". They can be passed. A MuseScore plugin (QML) without a window goes on running after it is started, sees the open score with its unsaved changes and undo, and may write in the temporary folder. A VST3 instrument runs in the same process, so both know the file: `score-singer-<process number>.json`.

- **Reading:** MuseScore 4 tells plugins nothing about edits, so the add-on reads the score over and over, at most 8 ms at a time, about twice a second for a small score. It writes only when something changed, and shows every 2 s that it still runs.
- **Times:** the add-on asks MuseScore for its own playback clock, so fermatas and gradual tempo changes are right. Repeats, endings and jumps are played out by the app's own code (`playOrder.ts`). For a score with all of these, note times were the same as in MuseScore's own MIDI export.
- **Starting it** is the user's step, once for each score opened: MuseScore has no plugin that starts by itself, and opens each further score in a process of its own.
- **Without it**, the plugin reads the last saved score: the one MuseScore was started with, or the latest of its recent ones that uses Score Singer and has the notes that MuseScore plays.

## Decision 3: which part an instrument sings

MuseScore doesn't tell an instrument its part. A new one takes the first part with words that no other Score Singer sings, which is right when they are added from the top. Then it listens: once the notes MuseScore plays are clearly another part's, it goes over to that one. The window shows the part and its first words, and a part chosen there stays. The choice is saved with the score.

The voice follows the part's range (Air is an alto, Cicada a baritone, Quake a bass) until one is chosen.

## Decision 4: the app's own lyrics code

What the engines sing for a note took many fixes: split words, two syllables on a note, numbers, Hebrew points, words in another language. Rewriting that in C++ would make two versions that drift apart. Instead `src/musescoreVoices/` turns the score into the app's note events and calls the same functions the app does. esbuild (which comes with Vite) bundles it into one file, and the singer runs that in QuickJS, with a small XML reader in place of the browser's.

`evenLoudness` is the one part rewritten in C++, since it runs once, when the folder is built.

## Decision 5: a process that sings

The plugin itself only cuts parts into phrases, keeps them and mixes them. The engines run in a process of their own, `singer`:

- A crash in an engine must not take MuseScore and an unsaved score with it. The plugin starts the singer again.
- Sinsy keeps its state in static variables, so each phrase needs a fresh process, as the app gives each part a fresh WebAssembly instance.

## Decision 6: phrases

A line is cut at rests of 0.3 s or more, and each phrase is sung by itself and remembered by what it sings. An edit has only its own phrase sung again, and an undo has none. Two singers run side by side: a phrase takes about a hundredth of its length. In an export the plugin waits for each phrase; in playback, one that isn't ready is silent.

Notes of a chord are sung as lines of their own, the highest first, as the app does. Dynamics are MuseScore's: it turns the instrument up and down.

## Decision 7: the window

Drawn as a mock first, and built as the user approved it on Dec 27 ("Build it"): the part, four voices, the part's first words, and whether it sings live or from the last save. It is made with VSTGUI, which comes with the SDK.

## Risks

- A MuseScore release can change what an add-on may read or write. Then the plugin falls back to the last saved score.
- MuseScore's command line starts an export before its VST3 instruments are loaded, so they are silent there. The workflow therefore tests the plugin in a small host of its own (`tests/plugin_test.cpp`), and MuseScore on a Mac only loads it.
- The folder is about 250 MB, nearly all OddVoices' recordings.
- The Mac files are not signed by a registered Apple developer. The installer takes the "downloaded" mark off its own copies, which it says.
