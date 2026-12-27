# Tasks: the voices as sounds in MuseScore

Asked for by the user on Dec 27.

## 1. The library

- [x] 1.1 The functions MuseScore looks up, with the voices as instruments (`src/library.cpp`).
- [x] 1.2 `plan.ts`: MuseScore's notes to what each engine sings, by the app's own code. Unit tests.
- [x] 1.3 The singer, with OddVoices and Sinsy built natively.
- [x] 1.4 Phrases sung in the background and mixed: playback, export, notes heard while writing.
- [x] 1.5 `library_test`: loads the library as MuseScore does and checks each voice's pitches, rests, edits and chords.
- [x] 1.6 In MuseScore 4.7.8 on Linux: a line and a four-part score exported, both engines in one score, playback in the window.

## 2. The Mac

- [x] 2.1 Workflow: builds for Apple silicon and Intel, runs `library_test`, and has the released MuseScore export a score and open through the installed app.
- [x] 2.2 Installer and its "MuseScore with singing voices" app; `--remove` takes both away.
- [ ] 2.3 The user's Mac: install, play a score of theirs, listen, edit a word while it is open.

## Follow-ups

- [ ] F.1 Windows: the singer's processes and sockets need Windows' own calls.
- [ ] F.2 Choose the lyrics' language in MuseScore. Now it is guessed from the letters, so Spanish or German lyrics are sung as English. MuseScore passes sound flags on as "presets", which could name the language.
- [ ] F.3 Slurs, breath marks and vibrato, which MuseScore passes on.
- [ ] F.4 Muse Sounds or Cantai in the same window (Decision 2).
