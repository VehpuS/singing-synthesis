## ADDED Requirements

### Requirement: A part keeps its voice whatever its lyrics language

The system SHALL NOT change a part's voice, or suggest another voice, because of the part's lyrics language. Every voice SHALL sing every language the app offers: Sinsy with the language's own sounds and the oddvoices voices with the nearest English sounds. Loading a sample score SHALL keep each part's voice as loading an uploaded score does.

#### Scenario: A language demo keeps the default voice

- **GIVEN** no score is loaded and no voice was chosen
- **WHEN** the user chooses the Hebrew language demo
- **THEN** the part "Melody" is on the "air" voice, the lyrics language is Hebrew, and the part sings its Hebrew words

#### Scenario: A language demo keeps a chosen voice

- **GIVEN** a score whose first part the user put on "sinsy"
- **WHEN** the user loads the choir sample
- **THEN** its first part is on "sinsy" and the others on "air"

#### Scenario: No card note suggests Sinsy

- **WHEN** a part on an oddvoices voice sings words that aren't English
- **THEN** its card says it sings them with English sounds and names no other voice
