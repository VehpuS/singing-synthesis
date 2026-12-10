## Purpose

Make every surface of the app usable with a keyboard, a screen reader, touch and zoom, to WCAG 2.2 AA, and keep it that way with automated checks.

## ADDED Requirements

### Requirement: Everything is reachable and operable by keyboard

The system SHALL let every interactive control, including file upload, be reached with Tab in a logical order and operated with Enter or Space, and SHALL show a visible focus indicator with at least 3:1 contrast on every focused control.

#### Scenario: Upload by keyboard

- **GIVEN** a freshly loaded page
- **WHEN** the user presses Tab until the upload control is focused and presses Enter
- **THEN** the file chooser opens

#### Scenario: Skip to parts

- **WHEN** a keyboard user presses Tab once on a page with a score loaded
- **THEN** a visible "Skip to parts" link is focused and activating it moves focus to the first part

### Requirement: Controls have accurate names and valid structure

The system SHALL give every control an accessible name that states its action and target, and SHALL NOT nest interactive controls inside one another.

#### Scenario: No nested buttons

- **WHEN** the document is checked for interactive elements inside buttons or links
- **THEN** none are found

#### Scenario: Labeled fields

- **GIVEN** a score with parts ready
- **THEN** the voice choice, the lyrics field and the position and volume sliders each expose a visible or programmatic label

### Requirement: Headings outline the page

The system SHALL use one level-1 heading for the app, a level-2 heading per part and per top-level section, and SHALL NOT skip heading levels.

#### Scenario: Heading list

- **GIVEN** a 3-part score loaded
- **THEN** the heading list is the app title (level 1), then the three part names (level 2), then the remaining sections (level 2)

### Requirement: Dialogs manage focus

The system SHALL move focus into a dialog when it opens, keep it there while open, close it with Escape, and return focus to the control that opened it.

#### Scenario: Escape closes

- **GIVEN** the lyrics dialog is open
- **WHEN** the user presses Escape
- **THEN** the dialog closes and focus is on the menu button that opened it

### Requirement: Touch targets

The system SHALL give every interactive control a hit area of at least 44 × 44 CSS pixels, with at least 8 px between adjacent targets' visible edges on touch layouts.

#### Scenario: Automated target check

- **WHEN** the browser suite measures every visible control at the three reference viewports
- **THEN** none has a hit area smaller than 44 × 44 px

### Requirement: Automated accessibility checks pass

The system SHALL pass an automated WCAG 2.2 AA scan with no violations on the empty, generating, ready, playing, score-open, lyrics-dialog and details-dialog states, in both colour schemes and at the three reference viewports, as part of the pull request checks.

#### Scenario: Pull request with a regression

- **GIVEN** a change that adds an unlabeled icon button
- **WHEN** the pull request checks run
- **THEN** the accessibility check fails and names the button
