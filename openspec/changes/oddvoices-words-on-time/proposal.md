# Proposal: OddVoices words on time

## Why

On the OddVoices voices (air, cicada, quake), some words made every later word in the part come a note late. Found while planning the UTAU import (`import-utau-projects` F.1), and confirmed with the live engine on Dec 26. OddVoices moves on by one vowel for each note it starts, so a note whose text it reads as two vowels passes the second on to the next note. That happens in ordinary scores in two ways:

- A piece of a split word is read by itself, by its spelling or as an abbreviation: "tion" as "tie-own", "ba" as "B.A.". Of 5,970 common English words split into syllables, 840 (14%) have such a piece.
- A word of two syllables is written on one note: "heaven", "our", "fire", "every".

The user asked for the fix in a PR of its own.

## What Changes

- Each note sings its own syllable. A split word that OddVoices misreads is sung as it reads the whole word, one syllable a note.
- A note with two or more syllables is divided between them: the full vowel is held, and the others are sung quickly.
- Parts without such words are sung exactly as before.

Out of scope: the sound of split words that already stay on time ("ma-ny" is read piece by piece, F.1), and Sinsy, which reads one syllable a note as it is.

## Capabilities

### Modified Capabilities

- `score-audio-pipeline`: each note sings its own syllable.

## Impact

- The engine's wrapper gains `pronounce` (`src/oddvoices/cpp/oddvoices_wasm.cpp`); the engine itself (a submodule) doesn't change.
- New `src/oddvoices/fitSyllables.ts`, run in the oddvoices worker, and `src/oddVoiceJSON/lyricNotes.ts`.
- The lyrics shown, edited and downloaded as JSON don't change.
