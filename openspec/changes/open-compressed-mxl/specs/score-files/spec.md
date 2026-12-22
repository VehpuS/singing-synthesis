## ADDED Requirements

### Requirement: The app opens compressed .mxl scores

The system SHALL open a compressed MusicXML file (.mxl, a zip archive) wherever it opens an uncompressed one: the Upload MusicXML button, a file dropped on the window on desktop, and the `load_score_from_url` agent tool. It SHALL recognise the archive by its content (the zip signature), not by its file name, SHALL take the score named by the first MusicXML `rootfile` in `META-INF/container.xml`, or the archive's only MusicXML file when there is no usable container, and SHALL read it as it reads an uncompressed upload. The file chooser SHALL NOT filter files by type, so .mxl files can be picked on phones.

#### Scenario: Uploading an .mxl file

- **GIVEN** the app at 390 × 844, 844 × 390 or 1440 × 900
- **WHEN** the user uploads "satb-short.mxl", a zip whose container names the four-part sample's MusicXML
- **THEN** the loading state says "Reading “satb-short.mxl”…", and the same four parts are listed and sung as for "satb-short.musicxml"

#### Scenario: Dropping an .mxl file on desktop

- **GIVEN** the app at 1440 × 900 with no score
- **WHEN** the user drops an .mxl file on the window
- **THEN** its parts are listed, as for an upload

#### Scenario: A MusicXML 4.0 archive

- **WHEN** the user uploads an .mxl whose first entry is a stored `mimetype` and whose container lists a PDF before the MusicXML file
- **THEN** the MusicXML file is the one read

#### Scenario: No container

- **WHEN** the user uploads a zip with no `META-INF/container.xml` and one `.musicxml` entry
- **THEN** that entry is read

#### Scenario: An .mxl with another extension

- **WHEN** the user uploads an .mxl file renamed to "score.xml"
- **THEN** it opens as an .mxl

#### Scenario: A UTF-16 score inside

- **WHEN** the score inside the archive is UTF-16 with a byte order mark
- **THEN** it is decoded as UTF-16 and its parts are listed

### Requirement: A compressed file that can't be opened says why

When an .mxl file can't be opened, the system SHALL end the loading state, keep the current score, and show a message that names the file and says what to do: damaged, no MusicXML score inside, compressed in a way the app can't open, a score over 25 MB, or a browser that can't inflate. The 25 MB limit SHALL apply to the inflated score while it is inflated, whatever sizes the archive states.

#### Scenario: A damaged archive

- **GIVEN** a score is loaded
- **WHEN** the user uploads "Ave.mxl", which starts like a zip but is cut short
- **THEN** the message says “Ave.mxl” looks like a compressed MusicXML file but is damaged, and the loaded score stays

#### Scenario: No score inside

- **WHEN** the user uploads a zip holding only a PDF
- **THEN** the message says the file has no MusicXML score inside

#### Scenario: An archive that inflates past the limit

- **WHEN** the user uploads a small archive whose score inflates to more than 25 MB
- **THEN** inflating stops at the limit, and the message says the score is too large to open here
