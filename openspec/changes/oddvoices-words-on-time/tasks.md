# Tasks: OddVoices words on time

Asked for by the user on Dec 26. One PR.

## 1. One syllable a note

- [x] 1.1 `lyricNotes`: each note's words and whether it goes on with a word, for the score's lyrics and for edited ones. Unit tests: as many as the notes OddVoices starts, in parts with chords, rests, held notes, numbers and no words.
- [x] 1.2 `pronounce` in the engine's wrapper, and `fitSyllables` in the worker (Decisions 1 to 3). Unit tests with the engine's own readings.
- [x] 1.3 Measured on 5,970 common words, each split into syllables: 840 had a piece with two vowels, and none passes a vowel on now. The user's own test score and the app's sample have no such word, so they are unchanged.
- [x] 1.4 Full lane: `e2e/words-on-time.spec.ts` sings both kinds with the real engine and checks the vowel of the word after. Passed on CI.
- [x] 1.5 "Technical notes" in the README.

## 2. Joined-up words (from the user's listen, Dec 26)

- [x] 2.1 A split word is one pronunciation, read as a whole word where the dictionary has it, and starts again after a rest (Decisions 2 and 4). Unit tests.
- [x] 2.2 The last syllable on a note gets time to be heard, and the right one is held (Decision 3). Unit tests.
- [x] 2.3 `evenLoudness` (Decision 5). Unit tests on a small voice file.
- [x] 2.4 Measured on the real engine, on 270 split words and all three voices (Decisions 4 and 5), and on the user's own score: as many notes, at the same times, with no clipping.
- [x] 2.5 Full lane: "ce-le-bra-tion" and "our" in `e2e/words-on-time.spec.ts`. Passed on CI.

## 3. Manual check (the user)

- [x] 3.1 Listen to the new samples. Asked whether to merge if they sound right, the user said to (Dec 26).

## Follow-ups

- [ ] F.1 The hand-written fixes in `lyricsHelpers.ts` ("be lieve", "lis ten") may no longer be needed, now that split words are read whole.
- [ ] F.2 Hold the stressed syllable of "begin" and "machine" on one note. It needs the dictionary's stress marks, which the engine drops.
