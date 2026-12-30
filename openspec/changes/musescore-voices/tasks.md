# Tasks: the voices as a sound in MuseScore

Asked for by the user on Dec 27.

## 1. The plugin and the add-on

- [x] 1.1 `plan.ts`: notes to what each engine sings, by the app's own code. Unit tests.
- [x] 1.2 The singer, with OddVoices and Sinsy built natively.
- [x] 1.3 Phrases sung in the background and mixed: playback, export, notes heard while writing.
- [x] 1.4 Try every way to pass live lyrics (Decision 2).
- [x] 1.5 The window, as a mock the user approved.
- [x] 1.6 The add-on, and reading its score and a saved one (`liveScore.ts`, `savedScore.ts`). Unit tests.
- [x] 1.7 The VST3 instrument and its window.
- [x] 1.8 `plugin_test`: loads the plugin as MuseScore does and checks parts, pitches, rests, unsaved changes, each voice's loudness, saved choices and a saved score.
- [x] 1.9 In MuseScore 4.7.8 on Linux: four parts beside MuseScore's own sounds, played live and exported, an unsaved change heard, choices kept in the score, and note times compared with MuseScore's MIDI export.
- [x] 1.10 Four voices in MuseScore's own menu in place of a choice in the window, after the user tried it.
- [x] 1.11 The add-on starts with each score, and goes on writing where the temporary folder is a link, as on a Mac.

## 2. The Mac

- [x] 2.1 Workflow: builds for Apple silicon and Intel, runs `plugin_test`, opens the window, and has the released MuseScore open a score with the installed voices, whose words the add-on goes on passing by itself.
- [x] 2.2 Installer, which sets the add-on to start by itself; `--remove` takes all of it away, the first version too.
- [x] 2.3 The user's Mac: a score of theirs, with Score Singer beside their other sounds.

## Follow-ups

- [ ] F.1 Windows: the singer's processes and sockets need Windows' own calls.
- [x] F.2 Choose the lyrics' language, which is guessed from the letters, so Spanish or German lyrics are sung as English. Done in `openspec/changes/align-lyrics-languages`, in a panel beside the score instead of the window.
- [ ] F.3 Slurs, breath marks and vibrato.
- [ ] F.4 Fermatas when singing from the last save.
- [x] F.5 A release to download, in place of a workflow run's files.
