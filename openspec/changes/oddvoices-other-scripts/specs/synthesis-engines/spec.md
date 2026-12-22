## ADDED Requirements

### Requirement: oddvoices voices sing non-English words with their own sounds

When a part is sung by an oddvoices voice, the system SHALL send each syllable whose language is not English, in any writing system, to oddvoices as its pronunciation in X-SAMPA between slashes, made from eSpeak NG's phonemes for that syllable in its language and mapped onto oddvoices' phonemes, with exactly one vowel per syllable. English syllables SHALL be sent as written. A syllable with no vowel after mapping, or any syllable when the pronunciation can't be loaded, SHALL be sent as today: as written if it has letters a to z, on "ah" otherwise.

#### Scenario: A Hebrew part on an oddvoices voice

- **GIVEN** the Hebrew satb-short score
- **WHEN** the alto's voice is "air"
- **THEN** the alto's lyrics sent to oddvoices have one X-SAMPA word per syllable (the first, for "לָה", made from eSpeak's `lˈah`), the Hebrew dictionary is downloaded once, and the alto sings with sound on each note

#### Scenario: A Spanish part on an oddvoices voice

- **GIVEN** a score whose language is Spanish
- **WHEN** a part's voice is an oddvoices voice
- **THEN** its lyrics sent to oddvoices are X-SAMPA words made from eSpeak's Spanish phonemes, one per syllable, and the Spanish dictionary is downloaded once

#### Scenario: An English score is unchanged

- **WHEN** an English score's parts are sung by oddvoices voices
- **THEN** no phonemes are asked for, no Sinsy file is downloaded, and the lyrics sent are as today

#### Scenario: Pronunciation can't be loaded

- **GIVEN** the Sinsy module or the Hebrew dictionary fails to download
- **WHEN** a Hebrew part is sung by an oddvoices voice
- **THEN** the part sings on "ah" and its card says the words couldn't be pronounced, with Retry
