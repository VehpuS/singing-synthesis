## ADDED Requirements

### Requirement: A song has one language and any number of changes

The system SHALL sing a score's lyrics in the song's language except where a change says otherwise. A change SHALL name words, bars or a whole part, SHALL be for every part or for named parts, and SHALL be for every verse or for one. Where changes overlap, words SHALL come before bars, bars before a whole part, and a whole part before the song. The app and the MuseScore voices SHALL follow the same rules.

#### Scenario: A passage in every part

- **GIVEN** a four-part Spanish score
- **WHEN** the user selects bars 5 to 6 for all parts and picks German
- **THEN** every part sings the words of bars 5 and 6 in German and the rest in Spanish, and the list shows one change

#### Scenario: A word inside a passage

- **GIVEN** bars 5 to 8 are sung in German and one word in bar 7 in English
- **WHEN** the user picks French for bars 5 to 8
- **THEN** the word stays English, the message says so, and "Change them too" makes it French

#### Scenario: Part of a passage

- **GIVEN** bars 1 to 8 are sung in German
- **WHEN** the user picks Latin for bars 3 to 4
- **THEN** bars 1 to 2 and 5 to 8 stay German

#### Scenario: A repeat

- **GIVEN** a repeated passage with a word the user chose Hebrew for
- **THEN** the word is sung in Hebrew each time

### Requirement: The app has one place for lyrics languages

The app SHALL offer "Lyrics languages" for every score with words, whatever the parts' voices, above the parts and in each part's More actions menu. The dialog SHALL let the user select bars and words by pointer, touch and keyboard, SHALL offer the languages in use before the full list, and SHALL sing nothing again until Done.

#### Scenario: A Spanish song with the default voices

- **GIVEN** a Spanish score, guessed as English, with every part on "air"
- **THEN** the line above the parts says it is sung in English, guessed, and opens Lyrics languages

#### Scenario: Cancel

- **WHEN** the user makes changes and chooses Cancel
- **THEN** the languages are as before and no part is sung again

### Requirement: Choices made in MuseScore open in the app

The app SHALL read the languages that the MuseScore panel saved, from a MuseScore file and from its MusicXML export, and SHALL open a score whose saved languages it can't read as if it had none.

#### Scenario: The same file

- **GIVEN** a score saved in MuseScore with bars 5 to 6 in German
- **WHEN** it is opened in the app
- **THEN** Lyrics languages lists the change, and those bars are sung in German
