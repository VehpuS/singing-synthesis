# Tasks: the voices as sounds in MuseScore

Asked for by the user on Dec 27.

## 1. The library

- [x] 1.1 The functions MuseScore looks up, with the voices as instruments (`src/library.cpp`).
- [x] 1.2 `plan.ts`: MuseScore's notes to what each engine sings, by the app's own code. Unit tests.
- [x] 1.3 The singer, with OddVoices and Sinsy built natively.
- [x] 1.4 Phrases sung in the background and mixed: playback, export, notes heard while writing.
- [x] 1.5 `library_test`: loads the library as MuseScore does and checks each voice's pitches, rests, edits and chords.
- [x] 1.6 In MuseScore 4.7.8 on Linux: a line and a four-part score exported, both engines in one score, playback in the window.
- [x] 1.7 Muse Sounds' own library loaded beside the voices (`src/other_library.cpp`), after the user's "I want additional voices, not for them to be replaced". `beside_test` runs both against a stand-in, also a newer one and one that doesn't start. In MuseScore 4.7.8 on Linux with the stand-in: both makers in the mixer, one score with both exported, and new parts keep the other library's sounds.

## 2. The Mac

- [x] 2.1 Workflow: builds for Apple silicon and Intel, runs `library_test`, and has the released MuseScore export a score and open through the installed app.
- [x] 2.2 Installer and its "MuseScore with singing voices" app; `--remove` takes both away.
- [ ] 2.3 The user's Mac: play a score of theirs, listen, edit a word while it is open. Installing worked on Dec 27.
- [ ] 2.4 The user's Mac: Muse Sounds and Cantai beside the voices, playing in one score.

## Follow-ups

- [ ] F.1 Windows: the singer's processes and sockets need Windows' own calls.
- [ ] F.2 Choose the lyrics' language in MuseScore. Now it is guessed from the letters, so Spanish or German lyrics are sung as English. MuseScore passes sound flags on as "presets", which could name the language.
- [ ] F.3 Slurs, breath marks and vibrato, which MuseScore passes on.
- [ ] F.4 Propose to MuseScore that it load more than one sound library (Decision 2).
