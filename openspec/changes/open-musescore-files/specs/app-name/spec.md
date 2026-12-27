## ADDED Requirements

### Requirement: The app has one name

The app SHALL be called "Score Singer" wherever it names itself: the page title, the top bar in every layout, About, the Help guide, notices, link previews, the pages and files for AI agents, and the READMEs. "MusicXML" SHALL be used for the file format and not for the app. About, `about.md` and the JSON-LD SHALL also give the earlier name, MusicXML Singer, once each.

#### Scenario: The same name on a phone and a computer

- **WHEN** the user opens the app at 390 × 844, 844 × 390 and 1440 × 900
- **THEN** the page title and the top bar say "Score Singer" at each

#### Scenario: Someone who knew the old name

- **WHEN** the user opens About
- **THEN** its first sentence says that Score Singer was formerly MusicXML Singer

### Requirement: What was made under the old name keeps working

The app's address, the plugin's id, the skill's id, the tool names and the skill versions already released SHALL stay as they were.

#### Scenario: A link shared before the rename

- **WHEN** someone follows a link to `https://vehpus.github.io/singing-synthesis/`
- **THEN** the app opens, as Score Singer

#### Scenario: An installed plugin

- **GIVEN** the plugin installed as `musicxml-singer@vehpus`
- **WHEN** it is updated
- **THEN** it gets the new version, shown as "Score Singer"
