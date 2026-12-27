## ADDED Requirements

### Requirement: The app opens MuseScore scores

The system SHALL open scores saved by MuseScore 3 and 4, compressed (.mscz) or not (.mscx), wherever it opens a MusicXML score: the Upload button, a file dropped on the window on desktop, and the `load_score_from_url` agent tool. It SHALL recognise them by their content, not their file name.

#### Scenario: Uploading a choir score

- **GIVEN** the app at 390 × 844, 844 × 390 or 1440 × 900
- **WHEN** the user uploads a .mscz with four parts named "Soprano", "Alto", "Tenor" and "Bass"
- **THEN** four parts with those names are listed, the score view shows them with their words, and all four can be played together

#### Scenario: A renamed file

- **WHEN** the user uploads a .mscz renamed to "score.zip"
- **THEN** it opens as a MuseScore score

#### Scenario: A compressed MusicXML file

- **WHEN** the user uploads an .mxl file
- **THEN** it opens as it did before

### Requirement: A MuseScore score is the same as its MusicXML export

Parts, notes, rests, words in every verse, repeats and endings SHALL be those of the MusicXML that MuseScore exports from the same score, so that the parts are listed, shown in the score view, sung, edited and downloaded in the same way. Besides tempo (below), two things SHALL differ from the export, because the app would sing the export wrong:

- a transposing part is written at the pitch it sounds, where the export writes the pitch on the page with a `<transpose>`;
- the notes of a staff with its own time signature last as long as MuseScore plays them against the other staves.

#### Scenario: The same score as MusicXML

- **GIVEN** a score saved as .mscz and exported from the same MuseScore as .musicxml
- **WHEN** the user opens each
- **THEN** every part has the same notes, words and length in both, apart from the two differences above

#### Scenario: A transposing part

- **WHEN** a .mscz has a part written a tone above its sounding pitch
- **THEN** it is sung at its sounding pitch

#### Scenario: Hebrew words

- **WHEN** the user uploads a .mscz whose lyrics are Hebrew with vowel points
- **THEN** the score view shows the same words, and the lyrics language is Hebrew

#### Scenario: Verses and repeats

- **WHEN** a .mscz has two verses under a repeated passage with a first and a second ending
- **THEN** the passage is sung twice, each time with its own verse and its own ending

### Requirement: Tempo follows MuseScore's playback

The system SHALL use every tempo mark that sets a new speed at one place, whether the score shows it or not. A mark of the kind "a tempo" or "Tempo I" that follows its text SHALL return to the earlier tempo, whatever number is stored with it. Gradual changes (rit., accel.) are not covered: the music keeps its speed through them, as it does for MusicXML.

#### Scenario: A hidden tempo mark

- **WHEN** a .mscz has a hidden mark of 60 beats a minute at bar 5, after 120
- **THEN** the bars before it are sung at 120 and those from bar 5 at 60

#### Scenario: Back to the first tempo

- **WHEN** a .mscz starts at 76, changes to 92, and then has "Tempo I"
- **THEN** the music from there on is sung at 76

### Requirement: Parts stay together under a local time signature

When one staff has its own time signature against the others, the system SHALL make its bars last as long as theirs.

#### Scenario: Common time against six-four

- **WHEN** the voice is written in 4/4 against a piano in 6/4
- **THEN** each of the voice's bars lasts as long as the piano's

### Requirement: The app never shows a wrong or an empty MuseScore score

Before it shows a MuseScore score, the system SHALL check that every part's bars line up and that every note in the file was read. When a check fails, or the file is damaged, was saved by a version before MuseScore 3, has no notes, or holds over 25 MB of score text, compressed or not, the system SHALL end the loading state, keep the current score and show a message that names the file, says why, and says what to do in MuseScore when there is something to do.

#### Scenario: A score from an old MuseScore

- **GIVEN** a score is loaded
- **WHEN** the user uploads a .mscz saved by MuseScore 2
- **THEN** the message says to open it in MuseScore 3 or 4 and save it again, and the loaded score stays

#### Scenario: A score from a newer MuseScore that still reads

- **WHEN** the user uploads a .mscz whose format is newer than any tested and whose bars and notes all check out
- **THEN** it opens

#### Scenario: A score the reader gets wrong

- **WHEN** the notes read from a .mscz don't fill its bars, or are fewer than the file has
- **THEN** no part is listed, and the message says to export the score from MuseScore as MusicXML

#### Scenario: A damaged file

- **WHEN** the user uploads a .mscz cut off half way
- **THEN** the message says it looks like a MuseScore score but is damaged

#### Scenario: A file built to exhaust the browser

- **WHEN** the user uploads a small .mscz that unpacks to gigabytes, or whose text defines entities that repeat each other
- **THEN** it is refused in under a second with a message, and the page keeps working
