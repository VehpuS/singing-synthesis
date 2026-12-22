## ADDED Requirements

### Requirement: Language demos in the empty state

The empty state SHALL offer a "Try a language demo" menu listing short melodies in several languages, each named by its language with its title in its own script and language tag. Choosing one SHALL load that score in the score's language, each part keeping its voice (keep-voice-every-language).

#### Scenario: The Hebrew demo

- **GIVEN** no score is loaded
- **WHEN** the user opens "Try a language demo" and chooses Hebrew
- **THEN** the score loads with one part, "Melody", on the voice it had ("air" by default), the lyrics language is Hebrew, and the empty state is gone

#### Scenario: Titles in their own script

- **WHEN** the user opens the language demo menu
- **THEN** each item's title carries its language tag, and the Hebrew title is marked right to left
