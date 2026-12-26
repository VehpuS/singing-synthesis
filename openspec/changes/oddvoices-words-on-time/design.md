# Design: OddVoices words on time

## Decision 1: Ask the engine, in its worker

`pronounce(word)` gives the phonemes the engine would sing, from its own dictionary (CMUdict) or its letter rules. `fitSyllables` runs in the worker between the request and `sing`, so it judges by what will be sung, needs no second dictionary (3.7 MB) and no round trip.

Alternatives: count vowels in the app with spelling rules (they disagree with the engine on the words that matter); change the engine to take one syllable per note (a fork of the submodule to keep up).

## Decision 2: Only words it misreads change

Each note's text is read. If every note of a word has exactly one vowel, its text is sent as before, so a part with no misread word gives the same audio, byte for byte.

Otherwise, in this order:

1. The whole word is read, and cut into syllables before the consonants that English starts a syllable with. If there are as many as notes, each note gets one, in X-SAMPA between slashes: "sta-tion" is `/steI/ /S@n/`. One more syllable that starts with a glide and a schwa stays on its note ("in-spired", which the dictionary gives three).
2. A note whose text spells two or more syllables is divided (Decision 3).
3. A piece that spells one syllable is sung on one vowel: "xa-tion" ends in `/S@n/`, though no dictionary has it. An open syllable that the dictionary takes for initials is read by its letters ("ba").

A note's place in its word comes from the lyric's `<syllabic>` (`lyricNotes.ts`). In edited lyrics, unchanged syllables keep it, and a hyphen joins two. When the edited lyrics have another number of syllables than the score, they are sent as typed, as today: "station" typed for two notes still sings on both.

## Decision 3: Divide a note, holding the full vowel

The first vowel that isn't a schwa is held, and each other syllable takes a quarter of a second, or an equal share when the note is short: "hea-(ven)", "(a)-way", "fi-(re)". It is what singers do, and keeps every sound of the word. The pitches stay where they were.

Alternatives: an equal split (long notes break in the middle: "fi-re"); dropping vowels to one ("heav'n" is fine, but "every" and "away" lose a syllable).
