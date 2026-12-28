## ADDED Requirements

### Requirement: The voices sing the languages chosen for the score

MuseScore SHALL offer a "Lyrics languages" panel that follows what is selected in the score and sets the language of the song, a part, bars or words. The voices SHALL sing a choice without the score being saved. The choices SHALL be saved with the score and SHALL add nothing to its pages.

#### Scenario: Bars selected in the score

- **GIVEN** the panel is open
- **WHEN** the user selects bars 5 to 6 in every part and picks German
- **THEN** the voices sing those bars in German the next time they are played, unsaved

#### Scenario: Bars inserted before a change

- **GIVEN** bars 5 to 6 are German and the add-on is running
- **WHEN** the user inserts two bars at the start
- **THEN** the change is for bars 7 to 8
