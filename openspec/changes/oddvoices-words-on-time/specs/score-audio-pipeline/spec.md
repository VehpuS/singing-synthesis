## ADDED Requirements

### Requirement: Each note sings its own syllable

The system SHALL sing, on an OddVoices voice, the words written on each note on that note, however the engine reads their pieces. When a note has more than one syllable, the system SHALL sing them all within that note. A part whose words the engine already sings one syllable a note SHALL sound as it did.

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
