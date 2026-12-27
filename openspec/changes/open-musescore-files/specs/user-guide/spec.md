## ADDED Requirements

### Requirement: The guide names MuseScore files

The Help guide and `use.md` SHALL say that the app opens MuseScore's own files (.mscz) saved by MuseScore 3 or 4, and what to do with an older one.

#### Scenario: Getting started

- **WHEN** the user reads the guide's "Get started" section
- **THEN** it names .mscz before the MusicXML formats, and doesn't tell MuseScore users to export first

### Requirement: The start page invites a MuseScore file

The start page SHALL say, in every layout, that a MuseScore file (.mscz) opens as it is, and on desktop its line about dropping a file SHALL list .mscz with the other endings. The button that chooses a file SHALL be named for a score and not for one format.

#### Scenario: A first visit on a phone

- **GIVEN** the app at 390 × 844
- **WHEN** the user opens it with no score
- **THEN** the start page names .mscz, and its main button says "Upload score"
