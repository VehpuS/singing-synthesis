# Tasks: OddVoices words on time

Asked for by the user on Dec 26. One PR.

## 1. One syllable a note

- [x] 1.1 `lyricNotes`: each note's words and whether it goes on with a word, for the score's lyrics and for edited ones. Unit tests: as many as the notes OddVoices starts, in parts with chords, rests, held notes, numbers and no words.
- [x] 1.2 `pronounce` in the engine's wrapper, and `fitSyllables` in the worker (Decisions 1 to 3). Unit tests with the engine's own readings.
- [x] 1.3 Measured on 5,970 common words, each split into syllables: 840 had a piece with two vowels, and none passes a vowel on now. The user's own test score and the app's sample have no such word, so they are unchanged.
- [ ] 1.4 Full lane: `e2e/words-on-time.spec.ts` sings both kinds with the real engine and checks the vowel of the word after. Verify on CI.
- [x] 1.5 "Technical notes" in the README.

## 2. Manual check (the user)

- [ ] 2.1 Listen to the before and after samples.

## Follow-ups

- [ ] F.1 Sing every split word as the engine reads the whole word, not only the misread ones. Today "ma-ny" is "mah-nee" and "wo-man" is "woe-man". It would change how most scores sound, for the better by the few tried, so it needs a listen first. It also makes the hand-written fixes in `lyricsHelpers.ts` ("be lieve", "lis ten") unnecessary.
