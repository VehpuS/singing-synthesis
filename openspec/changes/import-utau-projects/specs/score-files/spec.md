## ADDED Requirements

### Requirement: The app opens UTAU and OpenUtau songs

The system SHALL open UTAU (.ust) and OpenUtau (.ustx) project files wherever it opens a MusicXML score: the Upload button, a file dropped on the window on desktop, and the `load_score_from_url` agent tool. It SHALL recognise them by their content, not their file name. Each track with notes SHALL become one part with the track's name, in the file's order, holding the notes of all the track's voice parts at their own positions, and the notes, rests, words, tempo changes and time signatures SHALL be kept, so that the parts are listed, shown in the score view, sung, edited and downloaded as those of a MusicXML score are.

#### Scenario: Uploading an OpenUtau project with several tracks

- **GIVEN** the app at 390 × 844, 844 × 390 or 1440 × 900
- **WHEN** the user uploads a .ustx with two tracks named "Lead" and "Harmony"
- **THEN** two parts with those names are listed, the score view shows both, and both can be played together

#### Scenario: Several voice parts on one track

- **WHEN** a .ustx has a track "Lead" with one voice part at bar 1 and another at bar 9
- **THEN** one part named "Lead" is listed, with the first voice part's notes from bar 1, rests, and the second's from bar 9

#### Scenario: Uploading a UTAU song in Shift-JIS

- **WHEN** the user uploads a .ust whose lyrics are kana saved as Shift-JIS
- **THEN** the part's lyrics show the same kana, and the lyrics language is Japanese

#### Scenario: A tempo change

- **WHEN** a song changes from 120 to 60 beats a minute after eight beats
- **THEN** the first eight beats last 4 seconds and the next eight last 8 seconds

#### Scenario: A renamed file

- **WHEN** the user uploads a .ustx renamed to "song.txt"
- **THEN** it opens as an OpenUtau project

### Requirement: Imported words are sung one syllable per note

The system SHALL write an imported song so that each written note carries at most one syllable: an English word continued over "+" notes SHALL be split between them; when a word has more syllables than notes, its last note SHALL be replaced by notes on the same pitch, equal in length to within 10 ms at 120, one for each syllable left, that together last as long as the original; and a note that only holds a syllable SHALL be sung on its own pitch without a new one. Japanese lyrics in Latin letters SHALL be sung as Japanese.

#### Scenario: A word over two notes

- **WHEN** a .ustx has "mountains" on C4 and "+" on E4, then "with" on G4
- **THEN** "moun" is sung on C4, "tains" on E4 and "with" on G4

#### Scenario: Two syllables on one note

- **WHEN** a .ustx has "really" on a quarter note on C4 and "me" on the next note
- **THEN** the score has "real" and "ly" on two eighth notes on C4, and "me" is sung on its own note

#### Scenario: Japanese in Latin letters

- **WHEN** a track with a Japanese phonemizer has the lyrics "shi" and "ka"
- **THEN** the part's lyrics are "し" and "か", sung in Japanese

### Requirement: Songs timed by hand get a readable score

When fewer than 95% of a song's note starts and ends lie on a 64th note or a 32nd-note triplet, the system SHALL move them to the nearest sixteenth, in the score and in the sound alike, without dropping a note.

#### Scenario: A song timed by hand

- **WHEN** the user uploads a .ustx whose notes start a few hundredths of a second off the beat
- **THEN** the score view shows no value shorter than a sixteenth, but where a note is divided between syllables, and every word of the song is there

#### Scenario: A song on the grid

- **WHEN** the user uploads a .ustx written in sixteenths and eighth-note triplets
- **THEN** every note keeps its length

### Requirement: The app says what an import leaves out or why it fails

When an imported song has pitch bends, vibrato, expressions or audio tracks, the system SHALL say, in a line above the parts, which of those four it has and that they aren't used, and SHALL announce it to screen readers once, as a status message. The line SHALL stay while the song is open and SHALL be readable in full in every layout. When the song has none of them, the system SHALL show no such line. When a file that starts like a UTAU or OpenUtau song can't be read, has no notes, or passes a size limit (25 MB, 100 levels of nesting, any YAML alias, 64 tracks, 50,000 notes, 2,000 bars or 2,000 tempo changes), the system SHALL end the loading state, keep the current score and show a message that names the file and says why.

#### Scenario: A song with vibrato

- **WHEN** the user uploads a .ustx whose notes have vibrato
- **THEN** its parts are listed, and the line above them says "Opened with its notes and words. Not used here: vibrato."

#### Scenario: Everything left out, on a phone

- **GIVEN** the app at 390 × 844
- **WHEN** the user uploads a .ustx with pitch bends, vibrato, expressions and an audio track
- **THEN** the line above the parts names all four, wrapped and not cut short

#### Scenario: Another score replaces the song

- **GIVEN** a song with vibrato is open
- **WHEN** the user opens a MusicXML score
- **THEN** the line is gone

#### Scenario: A song with only an audio track beside its notes

- **WHEN** the user uploads a .ustx with plain notes and an audio track
- **THEN** the line names audio tracks and nothing else

#### Scenario: A file built to exhaust the browser

- **WHEN** the user uploads a small .ustx with thousands of nested lists, or aliases that repeat each other, or one note a billion ticks away
- **THEN** it is refused in under a second with a message, and the page keeps working

#### Scenario: A damaged project

- **GIVEN** a score is loaded
- **WHEN** the user uploads a .ustx whose text is no longer valid YAML
- **THEN** the message says the file looks like an OpenUtau project but is damaged, and the loaded score stays

#### Scenario: Dragging a file over the window

- **GIVEN** the app at 1440 × 900
- **WHEN** the user drags a .ustx over the window
- **THEN** the page says "Drop the file to load it"
