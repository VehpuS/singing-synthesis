## MODIFIED Requirements

### Requirement: Each part's voice picks its engine

The system SHALL offer, for each part, the oddvoices voices and a Sinsy voice in one Voice control, SHALL sing the part with the engine of the chosen voice, and SHALL keep oddvoices "air" as the default. The Sinsy option's description SHALL say how many languages it sings instead of "English only".

#### Scenario: Sinsy described in the menu

- **WHEN** the user opens a part's Voice menu
- **THEN** the oddvoices voices and the Sinsy voice appear under group labels "oddvoices" and "Sinsy", and the Sinsy option names its number of languages and says it is robotic

## ADDED Requirements

### Requirement: Sinsy sings in the score's lyrics language

The system SHALL give each score a lyrics language, guessed when the score is read from the lyrics' language tags, then their writing system, then English, and SHALL let the user change it for the score and give any part its own language. A Sinsy part SHALL sing its syllables as written (any script, accents and vowel points kept) in its own language if it has one, otherwise the score's. A word in another writing system, or one the score tags with another language, SHALL be sung in that language.

#### Scenario: A Hebrew score is guessed as Hebrew

- **GIVEN** a score whose lyrics are in Hebrew letters
- **WHEN** the score is read
- **THEN** its lyrics language is Hebrew and a Sinsy part's uscore starts with `voice he` and keeps the Hebrew syllables

#### Scenario: The user corrects the guess

- **GIVEN** a Latin-script score in Spanish, guessed as English, with the bass on "sinsy"
- **WHEN** the user sets the lyrics language to Spanish
- **THEN** the bass regenerates in Spanish and the oddvoices parts keep their audio

#### Scenario: A part keeps its own language

- **GIVEN** a score in Spanish with the bass and tenor on "sinsy", and the tenor set to German
- **WHEN** the user sets the score's lyrics language to French
- **THEN** the bass regenerates in French and the tenor keeps singing in German

#### Scenario: A Hebrew word in an English song

- **GIVEN** an English score with one word written in Hebrew letters, with the soprano on "sinsy"
- **WHEN** the soprano is sung
- **THEN** that word is sung in Hebrew, the rest in English, and the Hebrew dictionary is downloaded

#### Scenario: The user picks one word's language

- **GIVEN** a part on "sinsy" whose Edit lyrics lists a word sung in Hebrew
- **WHEN** the user taps the word, picks Spanish and saves
- **THEN** that word is sung in Spanish, the Spanish dictionary is downloaded, and the word's language stays when the part's language changes

### Requirement: A language's data downloads only when used

The system SHALL NOT fetch a language's eSpeak data until a Sinsy part sings in that language, SHALL fetch it at most once per session, and SHALL show a failed fetch with Retry as it does for a failed engine download.

#### Scenario: English needs no extra download

- **GIVEN** an English score with a part on "sinsy"
- **THEN** no language data file beyond the Sinsy module's own has been requested
