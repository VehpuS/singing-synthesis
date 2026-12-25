## ADDED Requirements

### Requirement: Repeats sung in full

The system SHALL sing a score's measures in the order its repeats, endings, da capo, dal segno, coda and fine give, in every part. Playback length, the syllable shown on each part's card and the downloaded audio SHALL follow that order. A file's marks SHALL never make the page hang.

#### Scenario: A repeat with two endings

- **GIVEN** a score with a measure, a first ending that repeats, a second ending and a last measure
- **WHEN** the user loads it
- **THEN** the measure and the first ending are sung, then the measure, the second ending and the last measure

#### Scenario: Da capo al fine

- **WHEN** a score ends with a da capo and has a fine
- **THEN** it is sung to the da capo, then from the start to the fine, without taking repeats again

### Requirement: Each time through has its own verse

The system SHALL sing a passage with several verses with the first verse the first time, the second the next, and so on. A passage with one line of words SHALL be sung with it every time. Verses SHALL never be sung together.

#### Scenario: Two verses in a repeat

- **GIVEN** a repeated passage with two verses
- **WHEN** the user loads the score
- **THEN** each part sings the first verse, then the second

#### Scenario: A refrain

- **GIVEN** a repeat that holds a passage with two verses and a refrain with one line of words
- **THEN** the refrain's words are sung after both verses

### Requirement: Choosing the verses

For a score in which a note has words in several verses, the system SHALL offer to sing all verses one after another, or once through with one. Changing it SHALL keep each part's voice, language and mix. When any part has lyrics the user edited, the system SHALL ask before it replaces them. A score with one verse SHALL show no such control.

#### Scenario: One verse

- **GIVEN** a score with two verses in a repeat
- **WHEN** the user chooses "Verse 2"
- **THEN** every part is sung again, once through, with the second verse and its ending

#### Scenario: Edited lyrics

- **GIVEN** a part whose lyrics the user edited
- **WHEN** the user chooses another verse and then "Keep my lyrics"
- **THEN** nothing changes

### Requirement: A number is sung as its word

The system SHALL sing a lyric that consists of a number as that number's word: Sinsy in the lyrics' language, and oddvoices in English for zero to twelve, on one note. A number beside a word SHALL be left out.

#### Scenario: Counting

- **WHEN** a note's lyric is "2" in an English score
- **THEN** the part sings "two", and the words after it stay on their own notes
