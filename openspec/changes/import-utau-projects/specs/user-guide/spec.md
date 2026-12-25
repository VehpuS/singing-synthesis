## ADDED Requirements

### Requirement: The guide names the UTAU formats

The Help guide and `use.md` SHALL say that the app opens UTAU (.ust) and OpenUtau (.ustx) songs, that they are sung by the app's own voices, and that pitch bends and vibrato aren't used.

#### Scenario: Getting started

- **WHEN** the user reads the guide's "Getting started" section
- **THEN** it names .ust and .ustx beside the MusicXML formats, and says what isn't used from them

### Requirement: The start page names the UTAU formats

The start page SHALL say, in every layout, that songs from UTAU and OpenUtau (.ust, .ustx) open too, and on desktop its line about dropping a file SHALL list .ust and .ustx with the MusicXML endings.

#### Scenario: A first visit on a phone

- **GIVEN** the app at 390 × 844
- **WHEN** the user opens it with no score
- **THEN** the start page names .ust and .ustx, and its main button is still "Upload MusicXML"
