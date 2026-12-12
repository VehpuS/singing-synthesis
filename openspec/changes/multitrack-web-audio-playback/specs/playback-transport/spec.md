## Purpose

Give the user one familiar, accessible set of controls to play, pause, stop and seek the whole score, the same on phones and desktops.

## ADDED Requirements

### Requirement: One transport for the whole score

The system SHALL offer exactly one set of transport controls for the score, available once at least one part's audio is ready, and SHALL NOT show a separate player per part.

#### Scenario: Parts ready

- **GIVEN** a score with three parts, all generated
- **WHEN** the page shows the parts
- **THEN** one transport bar is visible and no part shows its own play control

#### Scenario: Nothing ready yet

- **GIVEN** a score was uploaded and no part has audio yet
- **THEN** the transport is visible but disabled, and the app's status area says that audio is being generated (the transport does not repeat it)

### Requirement: Play and pause are one toggle

The system SHALL show a single play/pause control whose icon and accessible name reflect the current state ("Play" when stopped or paused, "Pause" while playing).

#### Scenario: Toggle

- **GIVEN** the transport is paused
- **WHEN** the user activates the control named "Play"
- **THEN** playback starts and the control is now named "Pause"

### Requirement: Stop returns to the start

The system SHALL provide a stop control, named "Stop", that halts playback and sets the position to 0:00.

#### Scenario: Stop

- **GIVEN** playback is at 2:15
- **WHEN** the user activates "Stop"
- **THEN** playback halts and the position reads 0:00

### Requirement: Seek with a slider and skip buttons

The system SHALL provide a seek slider named "Position" spanning the score length, with the elapsed and total time shown as m:ss, and buttons named "Back 5 seconds" and "Forward 5 seconds".

#### Scenario: Drag the slider

- **WHEN** the user drags the position slider to 1:30 and releases it
- **THEN** every part continues from 1:30 and the elapsed time reads 1:30

#### Scenario: Screen reader value

- **WHEN** a screen reader focuses the position slider at 1:30 of 3:05
- **THEN** it announces "Position, 1:30 of 3:05"

#### Scenario: Skip back near the start

- **GIVEN** the position is 0:03
- **WHEN** the user activates "Back 5 seconds"
- **THEN** the position becomes 0:00

### Requirement: Keyboard operation

The system SHALL let every transport control be reached and operated by keyboard, and SHALL toggle play/pause with the Space key and seek 5 seconds with the Left and Right arrow keys while focus is not in a text field, slider or button. On the position slider, the arrow keys SHALL seek 5 seconds from the exact playback position, not from a position rounded to a whole second.

#### Scenario: Space toggles

- **GIVEN** focus is on the page body and playback is paused
- **WHEN** the user presses Space
- **THEN** playback starts

#### Scenario: Arrow keys on the position slider

- **GIVEN** playback is at 0:00.6 and focus is on the position slider
- **WHEN** the user presses the Right arrow key
- **THEN** the position becomes about 0:05.6

#### Scenario: Typing lyrics

- **GIVEN** focus is in the lyrics editor
- **WHEN** the user presses Space
- **THEN** a space is typed and playback does not change

### Requirement: Touch-friendly controls

The system SHALL give every transport control a hit area of at least 44 × 44 CSS pixels.

#### Scenario: Phone portrait

- **GIVEN** a 390 × 844 viewport
- **THEN** each transport button and the slider thumb's hit area is at least 44 × 44 px

### Requirement: Current lyric per part

The system SHALL show, for each part with lyrics, the lyric being sung at the current position while playing.

#### Scenario: Following lyrics

- **GIVEN** part 1 sings "glo-" from 0:12 to 0:13
- **WHEN** the position is 0:12.5
- **THEN** part 1 shows "glo-" as its current lyric
