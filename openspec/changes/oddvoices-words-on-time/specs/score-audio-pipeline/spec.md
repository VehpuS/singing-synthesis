## ADDED Requirements

### Requirement: Each note sings its own syllable

The system SHALL sing, on an OddVoices voice, the words written on each note on that note, however the engine reads their pieces. When a note has more than one syllable, the system SHALL sing them all within that note.

#### Scenario: A split word the engine misreads

- **GIVEN** a score with "sta-" and "tion" on two notes and "me" on the third
- **WHEN** the part is sung by air
- **THEN** the third note sings "me"

#### Scenario: Two syllables on one note

- **GIVEN** a score with "heaven" on one note and "me" on the next
- **WHEN** the part is sung by air
- **THEN** the first note sings both syllables of "heaven", and the second sings "me"

#### Scenario: Edited lyrics with another number of syllables

- **WHEN** the user types "station" for two notes in "Edit lyrics"
- **THEN** its two syllables are sung on the two notes

### Requirement: Split words are sung joined up

The system SHALL sing a word that is split over several notes, on an OddVoices voice, as one word: read as a whole where the engine's dictionary has it, and with no silence between its notes, but for rests in the score. When one note has several syllables, the last SHALL be long enough to be heard before the voice fades. Within a word, no note SHALL stand out because of how loud the voice was recorded.

#### Scenario: A consonant inside a split word

- **GIVEN** a score with "ce-", "le-", "bra-" and "tion" on four notes in a row
- **WHEN** the part is sung by air
- **THEN** the sound goes on from "ce" into the "l" of "le" with no silence between them

#### Scenario: The end of a word on one note

- **GIVEN** a score with "our" on a long note
- **WHEN** the part is sung by air
- **THEN** its second syllable is heard before the note fades out

#### Scenario: A rest inside a word

- **GIVEN** a word with a rest between two of its notes
- **WHEN** the part is sung by air
- **THEN** the rest is silent, and the next syllable starts on its own note
