## ADDED Requirements

### Requirement: The voices are MuseScore sounds

The system SHALL offer both singing engines' voices as sounds in MuseScore Studio 4.7 and later, without changing MuseScore. A part given one SHALL sing the score's lyrics on its notes when the score is played and when its audio is exported.

#### Scenario: A line with lyrics

- **GIVEN** a score open in MuseScore started with the voices, with a soprano part and lyrics
- **WHEN** the score is played
- **THEN** each note is heard on its pitch and at its time, with its syllable

#### Scenario: Two engines in one score

- **GIVEN** a score whose soprano is given Air and whose alto is given Sinsy in the mixer
- **WHEN** its audio is exported
- **THEN** both parts are in it, in time with each other

#### Scenario: A word is changed

- **GIVEN** a score that has been played
- **WHEN** the user changes a syllable and plays it again
- **THEN** the new syllable is sung, and phrases that didn't change are not sung again

### Requirement: The words are sung as in the app

The system SHALL prepare lyrics for MuseScore with the same code as the app, so split words, held syllables, numbers and words in other writing systems are sung the same.

#### Scenario: A split word

- **GIVEN** "sta-" and "tion" on two notes
- **WHEN** Air sings them
- **THEN** they are sung as one word, a syllable a note

### Requirement: An engine's failure stays its own

The system SHALL keep MuseScore running when an engine fails, leave the failed phrase silent, and say why in MuseScore's log.

#### Scenario: The singer stops

- **WHEN** the singing process ends while a phrase is being sung
- **THEN** MuseScore keeps playing the other parts, and later phrases are sung

### Requirement: The voices are added to the sounds that are there

With Muse Sounds installed, MuseScore started with the voices SHALL have Muse Sounds, Cantai and the voices in the same mixer, and SHALL NOT give a part another sound than it would get without the voices.

#### Scenario: Three makers in one score

- **GIVEN** a score whose parts are given a Muse Sound, a Cantai voice and Air
- **WHEN** it is played or exported
- **THEN** each is heard

#### Scenario: Muse Sounds can't start

- **WHEN** Muse Sounds' library is missing or doesn't start
- **THEN** the voices are there without it, and MuseScore's log says so

### Requirement: Other sounds are left alone

Installing the voices SHALL NOT change MuseScore, Muse Sounds or Cantai, and removing them SHALL leave nothing behind.

#### Scenario: Muse Sounds after installing

- **GIVEN** the voices are installed
- **WHEN** MuseScore is opened by its own icon
- **THEN** it has Muse Sounds as before
