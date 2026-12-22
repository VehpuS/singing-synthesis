## ADDED Requirements

### Requirement: The guide says .mxl files open directly

The Help guide and `use.md` SHALL say that the app reads uncompressed .musicxml and .xml files and compressed .mxl files, and SHALL NOT ask people to convert an .mxl file in another program before uploading it.

#### Scenario: Free scores to try

- **WHEN** the user reads the guide's "Free scores to try" section
- **THEN** it says to download the score's MusicXML file (.musicxml or .mxl) and upload it, with no MuseScore export step

#### Scenario: use.md matches

- **WHEN** an agent reads `use.md`
- **THEN** it says .mxl files are read, as the guide does
