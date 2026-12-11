## Purpose

Turn an uploaded MusicXML choir score into one correctly timed, correctly pitched sung audio track per part, which the user can play and download, entirely in the browser.

## ADDED Requirements

### Requirement: Parts are found in the uploaded score

The system SHALL, after a MusicXML file is uploaded, show one part for every part, voice and chord level in the score, named after the score's part name with the voice and chord level when the part was split.

#### Scenario: Four-part score

- **GIVEN** a score with Soprano, Alto, Tenor and Bass parts
- **WHEN** the user uploads it
- **THEN** four parts are shown, named Soprano, Alto, Tenor and Bass

#### Scenario: Chords split into levels

- **GIVEN** a single-part score whose largest chord has three notes
- **WHEN** the user uploads it
- **THEN** three parts are shown, labeled chord level 1, 2 and 3 of 3

#### Scenario: Part without lyrics

- **GIVEN** a score whose part has notes but no lyrics
- **WHEN** the user uploads it
- **THEN** the part is sung on "ah", one syllable per note
- **AND** the part says that it has no lyrics in the score

#### Scenario: File that is not a score

- **GIVEN** a score is loaded
- **WHEN** the user uploads a file that is not a MusicXML score
- **THEN** an alert names the file and says it is not a MusicXML score the app can read
- **AND** the loaded score and its parts stay as they were, and no uncaught error occurs

### Requirement: Every part's audio is generated

The system SHALL generate sung audio for every part without further action from the user, show each part as generating until its audio is ready, and complete without errors for every score in the project's test fixtures.

#### Scenario: Generation completes

- **GIVEN** the app has loaded its default voice
- **WHEN** the user uploads a four-part fixture
- **THEN** all four parts become ready
- **AND** the browser console shows no errors and no request fails

#### Scenario: Deployed under a base path

- **GIVEN** the app is served under `/singing-synthesis/` as on GitHub Pages
- **WHEN** the user uploads a fixture
- **THEN** every part's audio is generated

### Requirement: Generated audio matches the score

The system SHALL produce, for each part, a WAV whose length is within 5% of the part's length from the score's tempo and note values, that is audible during notes and near-silent during rests, and whose sung pitch at the middle of each sustained note is within 50 cents of the written pitch.

#### Scenario: Length

- **GIVEN** a part of 8 bars in 4/4 at 120 beats per minute
- **THEN** its audio lasts 16 seconds ± 5%

#### Scenario: Rest is silent

- **GIVEN** a part with a whole-bar rest from 6 s to 8 s (the Alto of `satb-short`)
- **THEN** its audio between 6.2 s and 7.8 s is at least 30 dB quieter than its sung notes

#### Scenario: Pitch

- **GIVEN** a sustained A4 in the part
- **THEN** the audio at the middle of that note has a fundamental of 440 Hz ± 50 cents

### Requirement: Playback plays all parts

The system SHALL, when the user starts playback, play the audio of every ready part at once from the current position, and SHALL produce no sound from a part the user has muted or, while any part is soloed, from a part that is not soloed.

#### Scenario: All parts sound

- **GIVEN** a four-part score with every part ready
- **WHEN** the user presses play
- **THEN** sound from all four parts is output at the same time and the position advances

#### Scenario: Solo

- **WHEN** the user solos the alto part during playback
- **THEN** only the alto part's sound is output

### Requirement: Downloads match what was generated

The system SHALL let the user download each part's audio as a WAV file identical to the audio played for that part, and its oddvoices input as a JSON file, named after the part with its voice and chord level.

#### Scenario: Download audio

- **GIVEN** the part "Soprano" is ready
- **WHEN** the user downloads its audio
- **THEN** a file named `Soprano.wav` is saved, byte-identical to the audio played for Soprano

#### Scenario: Download JSON

- **WHEN** the user downloads the JSON of the part "Soprano"
- **THEN** a file named `Soprano.json` is saved containing the part's notes, timing and lyrics

### Requirement: Edits regenerate the part

The system SHALL regenerate a part's audio when its lyrics or voice change, and SHALL make the new audio and input the ones that are played and downloaded.

#### Scenario: Lyrics edited

- **WHEN** the user changes a part's lyrics and saves
- **THEN** the part regenerates, its new audio differs from the old, and its downloaded JSON contains the new lyrics

#### Scenario: Voice changed

- **WHEN** the user changes a part's voice
- **THEN** the part regenerates with the new voice and its downloaded audio differs from the previous one

#### Scenario: Voice fails to load

- **GIVEN** a part has generated audio with one voice
- **WHEN** the user picks a voice whose file cannot be loaded
- **THEN** the part shows an alert naming the voice and the reason, and saying which voice it still uses
- **AND** the part keeps its audio and its voice select shows the voice in use
