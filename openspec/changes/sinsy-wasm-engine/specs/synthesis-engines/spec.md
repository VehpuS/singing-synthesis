## Purpose

Let a singer pick which engine sings each part, download an engine only when a part uses it, and get audio from every engine on the same clock as the score.

## ADDED Requirements

### Requirement: Each part's voice picks its engine

The system SHALL offer, for each part, the oddvoices voices and a Sinsy voice in one Voice control, SHALL sing the part with the engine of the chosen voice, and SHALL keep oddvoices "air" as the default.

#### Scenario: Choose Sinsy for one part

- **GIVEN** the SATB sample is loaded and every part uses "air"
- **WHEN** the user chooses "sinsy" for the bass
- **THEN** the bass regenerates with the Sinsy engine, the other parts keep their audio, and the bass's Voice control reads "sinsy"

#### Scenario: Sinsy described in the menu

- **WHEN** the user opens a part's Voice menu
- **THEN** the oddvoices voices and the Sinsy voice appear under group labels "oddvoices" and "Sinsy", and the Sinsy option says it is English only and robotic

### Requirement: Engines download only when used

The system SHALL NOT download the Sinsy module until a part uses the Sinsy voice, and SHALL show loading, failure and Retry for it as it does for an oddvoices voice download.

#### Scenario: No Sinsy download by default

- **GIVEN** a score is loaded and no part uses "sinsy"
- **THEN** no Sinsy module or data file has been requested

#### Scenario: Sinsy fails to load

- **GIVEN** the Sinsy module cannot be downloaded
- **WHEN** the user chooses "sinsy" for a part
- **THEN** the app reports that the voice failed to load with a Retry, and the part keeps playing its previous audio

### Requirement: Sinsy audio follows the score's timing

The system SHALL make each Sinsy part's audio start at the score's start and place every note and rest at the time the score gives it, including after tempo changes, within 20 ms per minute of audio.

#### Scenario: Tempo change

- **GIVEN** a part of two whole notes at 120 bpm followed by two whole notes at 60 bpm
- **WHEN** it is sung with Sinsy
- **THEN** the audio is 12 seconds long (±20 ms) and the third note starts at 4 seconds

#### Scenario: Mixed engines stay together

- **GIVEN** the soprano uses "air" and the alto uses "sinsy"
- **WHEN** the user plays the score
- **THEN** both parts' audio have the same start and the same length within 20 ms per minute

### Requirement: Sinsy output is repeatable

The system SHALL produce the same audio for the same part input and voice every time it is sung in a session.

#### Scenario: Regenerate unchanged part

- **GIVEN** the alto was sung with "sinsy"
- **WHEN** the user switches it to "air" and back to "sinsy"
- **THEN** the downloaded WAV is byte-identical to the first one

### Requirement: Words a part has, or "ah"

The system SHALL sing each note's lyric syllable with Sinsy, carry a syllable's vowel across a melisma rather than repeating the whole syllable on each note, and sing "ah" on every note of a part that has no words.

#### Scenario: Wordless part

- **GIVEN** a part with notes and no lyrics
- **WHEN** it is sung with Sinsy
- **THEN** every note is sung on "ah"

#### Scenario: Melisma over two pitches

- **GIVEN** a syllable "night" sung over two notes of different pitch
- **WHEN** it is sung with Sinsy
- **THEN** the first note is sung on "night" and the second on its vowel, at the second note's pitch

#### Scenario: Edited lyrics

- **GIVEN** a part sung with "sinsy" whose score gives three syllables
- **WHEN** the user saves "glo ri a" in "Edit lyrics"
- **THEN** the part is sung again on "glo", "ri" and "a", one syllable on each note that starts one, with the score's melismas and rests
- **AND** the lyrics field says how many syllables the part sings and how many the lyrics have

#### Scenario: Edited lyrics with fewer syllables than the part

- **GIVEN** a part sung with "sinsy" that sings five syllables
- **WHEN** the user saves lyrics with three
- **THEN** the third syllable's vowel is held over the notes left
