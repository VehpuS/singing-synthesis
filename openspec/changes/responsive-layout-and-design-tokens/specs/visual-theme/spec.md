## Purpose

Give every surface of the app one coherent, readable visual system in light and dark, built from shared tokens instead of one-off values.

## ADDED Requirements

### Requirement: Light and dark follow the system

The system SHALL render in a dark scheme when the operating system prefers dark and a light scheme otherwise, with every surface, including JSON views, dialogs and menus, using the active scheme.

#### Scenario: Dark mode

- **GIVEN** the system prefers dark
- **THEN** the page background, cards, dialogs and the JSON views all use dark-scheme colors
- **AND** the browser's top bar color matches the app background

### Requirement: The score is drawn on paper

The system SHALL always render the score in black on a white surface, in both schemes.

#### Scenario: Score in dark mode

- **GIVEN** the system prefers dark and the score is shown
- **THEN** the notation is black on white inside a dark-scheme frame

### Requirement: Text and controls meet contrast minimums

The system SHALL give body text a contrast ratio of at least 4.5:1 and large text, icons and control boundaries at least 3:1 against their background, in both schemes.

#### Scenario: Automated check

- **WHEN** an accessibility scan runs on each app state in both schemes
- **THEN** it reports no color-contrast violations

### Requirement: Text scales with user settings

The system SHALL size text in relative units and remain usable, without overlapping or clipped controls, at 200% browser zoom on desktop and with the largest standard text size on phones.

#### Scenario: 200% zoom

- **GIVEN** a 1440 × 900 window at 200% zoom
- **THEN** every control remains visible and operable and no text is clipped

### Requirement: Motion respects reduced-motion

The system SHALL replace expanding, sliding and fading transitions with instant changes when the user prefers reduced motion.

#### Scenario: Reduced motion

- **GIVEN** the system prefers reduced motion
- **WHEN** the user opens the score pane or a dialog
- **THEN** it appears without animation
