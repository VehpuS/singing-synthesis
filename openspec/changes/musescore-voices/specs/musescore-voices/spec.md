## ADDED Requirements

### Requirement: The voices are a MuseScore sound

The system SHALL offer both singing engines' voices as an instrument in the mixer of MuseScore Studio 4.7 and later, without changing MuseScore. A part given it SHALL sing the score's lyrics on its notes when the score is played and when its audio is exported from MuseScore's window.

#### Scenario: A line with lyrics

- **GIVEN** a score with a soprano part and lyrics, whose sound is Score Singer
- **WHEN** the score is played
- **THEN** each note is heard on its pitch and at its time, with its syllable

#### Scenario: Repeats and verses

- **GIVEN** a repeated passage with two verses
- **WHEN** the score is played
- **THEN** the second verse is sung the second time, in time with the other parts

#### Scenario: Two engines in one score

- **GIVEN** a score whose soprano sings with Air and whose alto sings with Sinsy
- **WHEN** its audio is exported
- **THEN** both parts are in it, in time with each other

### Requirement: Changes are heard without saving

While the add-on runs, the system SHALL sing the open score with its unsaved changes. Otherwise it SHALL sing the last saved score and say so in its window.

#### Scenario: A word is changed

- **GIVEN** the add-on is running and the score has been played
- **WHEN** the user changes a syllable and plays it again without saving
- **THEN** the new syllable is sung, and phrases that didn't change are not sung again

#### Scenario: The add-on is off

- **GIVEN** a saved score whose sound is Score Singer
- **WHEN** it is opened and the add-on isn't started
- **THEN** it is sung as it was saved, and the window says how to hear changes

### Requirement: Each instrument sings its own part

The system SHALL find the part that an instrument is for, let the user choose another, and keep the choice and the voice in the score.

#### Scenario: A choir

- **GIVEN** a score with four parts
- **WHEN** each part is given Score Singer, from the top
- **THEN** each sings its own part, with a voice for its range

#### Scenario: The score is opened again

- **GIVEN** a score saved with Cicada chosen for the alto
- **WHEN** it is opened again
- **THEN** the alto sings with Cicada

### Requirement: The words are sung as in the app

The system SHALL prepare lyrics for MuseScore with the same code as the app, so split words, held syllables, numbers and words in other writing systems are sung the same.

#### Scenario: A split word

- **GIVEN** "sta-" and "tion" on two notes
- **WHEN** Air sings them
- **THEN** they are sung as one word, a syllable a note

### Requirement: An engine's failure stays its own

The system SHALL keep MuseScore running when an engine fails, and leave the failed phrase silent.

#### Scenario: The singer stops

- **WHEN** the singing process ends while a phrase is being sung
- **THEN** MuseScore keeps playing the other parts, and later phrases are sung

### Requirement: Other sounds are left alone

Installing the voices SHALL NOT change MuseScore or any other sound in it, and removing them SHALL leave nothing behind.

#### Scenario: Other makers' sounds in one score

- **GIVEN** a score with a part that has another maker's sound
- **WHEN** another part is given Score Singer
- **THEN** both are heard when it is played or exported
