# Proposal: OddVoices words on time

## Why

On the OddVoices voices (air, cicada, quake), some words made every later word in the part come a note late. Found while planning the UTAU import (`import-utau-projects` F.1), and confirmed with the live engine on Dec 26. OddVoices moves on by one vowel for each note it starts, so a note whose text it reads as two vowels passes the second on to the next note. That happens in ordinary scores in two ways:

- A piece of a split word is read by itself, by its spelling or as an abbreviation: "tion" as "tie-own", "ba" as "B.A.". Of 5,970 common English words split into syllables, 840 (14%) have such a piece.
- A word of two syllables is written on one note: "heaven", "our", "fire", "every".

The user asked for the fix in a PR of its own.

On Dec 26 the user listened to samples of the first fix and heard two more faults, both in the voices before it too:

- The "le" of "ce-le-bra-tion" wasn't sung. OddVoices sings each piece of a split word as a word, fading into a silence and starting again after it. That swallows consonants inside the word: a speech recognizer missed 38% of them on air.
- The second syllable of "our" on one note was hardly heard. It had a quarter of a second, and the voice fades out over half a second.

## What Changes

- Each note sings its own syllable. A split word is sung as OddVoices reads the whole word, one syllable a note.
- A split word is sung joined up, with no silence between its notes.
- A note with two or more syllables is divided between them: the one with the word's weight is held, and the last has time to be heard.
- Transitions that are recorded far louder than the vowels are turned down, since joined-up words use more of them.
- Words of one syllable are sung as before, but for that evening out.

Out of scope: Sinsy, which reads one syllable a note and joins them as it is.

## Capabilities

### Modified Capabilities

- `score-audio-pipeline`: each note sings its own syllable.

## Impact

- The engine's wrapper gains `pronounce` (`src/oddvoices/cpp/oddvoices_wasm.cpp`); the engine itself (a submodule) doesn't change.
- New `src/oddvoices/fitSyllables.ts` and `src/oddvoices/evenLoudness.ts`, run in the oddvoices worker, and `src/oddVoiceJSON/lyricNotes.ts`.
- The lyrics shown, edited and downloaded as JSON don't change.
