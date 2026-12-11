## Purpose

Let a singer find their part, shape the mix around it, fix its lyrics and take it away, with the same controls in every part and every layout.

## ADDED Requirements

### Requirement: Every part card has the same anatomy

The system SHALL show each part as a card with a heading (part name, plus voice and chord level when the part was split), its status, its mixer controls, its current lyric and a "More actions for <part>" menu, in the same order in every part and every layout.

#### Scenario: Split part heading

- **GIVEN** a part "Soprano" split into voice 2 at chord level 1 of 2
- **THEN** its heading reads "Soprano" with "Voice 2 · chord 1 of 2" as secondary text

#### Scenario: Generating part

- **GIVEN** a part whose audio is still generating
- **THEN** its card shows "Generating audio…" in place of the current lyric, and its mixer controls are present but disabled

### Requirement: Mixer controls per part

The system SHALL give each ready part a Mute toggle, a Solo toggle and a volume slider, with accessible names that include the part name, toggle state exposed as pressed/not pressed, and state shown by icon and text, not colour alone.

#### Scenario: Solo announced

- **WHEN** a screen reader user activates "Solo Alto"
- **THEN** the control is announced as pressed and the alto is soloed

#### Scenario: Other parts dimmed by solo

- **GIVEN** the alto is soloed
- **THEN** the other parts' cards show "Silenced by solo" and their controls remain operable

#### Scenario: Phone portrait mixer

- **GIVEN** a 390 × 844 viewport
- **THEN** Mute, Solo and the volume slider of each part each have a hit area of at least 44 × 44 px and do not overlap

### Requirement: Voice choice is labeled and shows regeneration

The system SHALL offer the voice choice as a control labeled "Voice", and SHALL show that the part is regenerating after the voice changes until its new audio is ready.

#### Scenario: Change voice

- **WHEN** the user picks "quake" for the bass part
- **THEN** the bass card shows that it is regenerating and the voice control reads "quake"

### Requirement: Overflow menu actions and order

The system SHALL offer, in each part's "More actions for <part>" menu and in this order: Edit lyrics, Download audio (.wav), Download JSON, Copy lyrics, Show conversion details; download and copy actions SHALL be unavailable until the part's audio is ready, where they depend on it.

#### Scenario: Menu order

- **WHEN** the user opens "More actions for Tenor"
- **THEN** the items are, in order: Edit lyrics, Download audio (.wav), Download JSON, Copy lyrics, Show conversion details

#### Scenario: Download names

- **GIVEN** the part "Soprano" split into voice 2 at chord level 1 of 2
- **WHEN** the user chooses Download audio (.wav)
- **THEN** a file named `Soprano_(voice_2)_chord-level_1-2.wav` is downloaded

### Requirement: Lyrics are edited in a dialog

The system SHALL edit a part's lyrics in a dialog with a labeled text field, Save as the only primary action (disabled until the text changes), Cancel, and "Restore generated lyrics" that asks for confirmation; on phones the dialog SHALL fill the screen and keep the field and Save visible above the on-screen keyboard.

#### Scenario: Save edited lyrics

- **WHEN** the user changes the lyrics and activates Save
- **THEN** the dialog closes, focus returns to the part's menu button, and the part regenerates with the new lyrics

#### Scenario: Cancel keeps nothing

- **WHEN** the user edits and activates Cancel
- **THEN** the part's lyrics are unchanged

#### Scenario: Keyboard open on a phone

- **GIVEN** a 390 × 844 viewport with the on-screen keyboard covering the lower half
- **THEN** the text field's caret line and the Save button are visible

### Requirement: Conversion details are available but out of the way

The system SHALL show a part's oddvoices events and debug information only on request, from "Show conversion details", in a dialog with a Copy action for each.

#### Scenario: Arranger reporting a bug

- **WHEN** the user chooses Show conversion details for part 1
- **THEN** a dialog shows the events and debug JSON, each with a "Copy" button

### Requirement: Failed parts can be retried

The system SHALL show, on a part whose audio failed to generate, an error message and a Retry action that requests the audio again.

#### Scenario: Retry

- **GIVEN** part 3 failed to generate
- **WHEN** the user activates Retry on part 3
- **THEN** part 3 shows it is generating again
