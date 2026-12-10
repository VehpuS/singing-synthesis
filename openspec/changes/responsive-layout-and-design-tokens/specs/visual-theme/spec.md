## Purpose

Give every surface of the app one coherent, readable visual system in light and dark, built from shared tokens instead of one-off values.

## ADDED Requirements

### Requirement: Light and dark follow the system

The system SHALL render in a dark scheme when the operating system prefers dark and a light scheme otherwise, with every surface, including JSON views, dialogs and menus, using the active scheme.

#### Scenario: Dark mode

- **GIVEN** the system prefers dark
- **THEN** the page background, cards, dialogs and the JSON views all use dark-scheme colors
- **AND** the browser's top bar color matches the app background

### Requirement: The score follows the color scheme by default

The system SHALL render the score as light notation on a dark page in the dark scheme and as black notation on a white page in the light scheme, unless the user has chosen a score appearance; all notation, including lyrics, SHALL have at least 4.5:1 contrast with the page.

#### Scenario: Score in dark mode

- **GIVEN** the system prefers dark, the user has not chosen a score appearance, and the score is shown
- **THEN** the notation and lyrics are light on a dark page

#### Scenario: Score in light mode

- **GIVEN** the system prefers light and the user has not chosen a score appearance
- **THEN** the notation is black on a white page

### Requirement: The user can choose the score's appearance

The system SHALL offer, wherever the score is shown, a "Score appearance" choice of Match theme, Light page or Dark page; the choice SHALL apply at once without losing the scroll position, and SHALL be remembered on this device across visits.

#### Scenario: Light page in a dark app

- **GIVEN** the system prefers dark
- **WHEN** the user chooses "Light page"
- **THEN** the score is black on white while the rest of the app stays dark

#### Scenario: Choice remembered

- **GIVEN** the user chose "Dark page"
- **WHEN** they reload the app with the system preferring light
- **THEN** the score is shown with a dark page

#### Scenario: Scheme changes while the score is open

- **GIVEN** "Match theme" is chosen and the score is shown
- **WHEN** the system switches from light to dark
- **THEN** the score switches to a dark page without reloading the file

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
