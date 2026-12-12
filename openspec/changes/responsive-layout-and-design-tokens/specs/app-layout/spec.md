## Purpose

Arrange the app's surfaces so a singer can upload a score, follow it and control playback comfortably on a phone held upright or sideways and on a desktop browser.

## ADDED Requirements

### Requirement: Layout is chosen by viewport size

The system SHALL use the phone landscape layout when the viewport is under 500 px tall and wider than tall, the desktop layout when it is at least 900 px wide and at least 500 px tall, and the phone portrait layout otherwise; the layout SHALL update on rotation or resize without losing playback, scroll position of the part list, or edits in progress.

#### Scenario: Rotate a phone while playing

- **GIVEN** a 390 × 844 viewport with playback running and the lyrics editor open
- **WHEN** the viewport becomes 844 × 390
- **THEN** the phone landscape layout is shown, playback continues uninterrupted and the lyrics draft is kept

#### Scenario: Tablet upright

- **GIVEN** a 820 × 1180 viewport
- **THEN** the phone portrait layout is shown

### Requirement: The page fills the viewport without horizontal scrolling

The system SHALL fill the dynamic viewport height with the app background in every layout, keep interactive content inside the safe areas, and SHALL NOT scroll horizontally at any width from 320 px up.

#### Scenario: Notched phone in landscape

- **GIVEN** an iPhone in landscape with safe-area insets of 47 px on the left and right
- **THEN** no control or text lies within the insets and the app background reaches the screen edges

#### Scenario: Narrowest supported width

- **GIVEN** a 320 × 640 viewport with a 6-part score
- **THEN** the document's scroll width equals the viewport width

### Requirement: Phone portrait layout

The system SHALL, in phone portrait, show a top bar with the app title, the status, and Score and Upload actions; the part list at full width; and the transport bar docked at the bottom above the home indicator.

#### Scenario: Parts use the width

- **GIVEN** a 390 × 844 viewport with a score loaded
- **THEN** each part card spans the viewport width minus no more than 16 px gutters on each side
- **AND** the transport bar is fixed at the bottom and does not cover the last part card when scrolled to the end

### Requirement: Phone landscape layout

The system SHALL, in phone landscape, keep the top bar and the transport bar each to a single row of at most 56 px, and SHALL show the score, when opened, as a side pane next to the part list rather than above it.

#### Scenario: Room for content

- **GIVEN** an 844 × 390 viewport with a score loaded and the score closed
- **THEN** at least 270 px of height remains for the part list

#### Scenario: Score beside the parts

- **WHEN** the user opens the score in phone landscape
- **THEN** the score and the part list are both visible side by side and each scrolls on its own

### Requirement: Desktop layout

The system SHALL, in the desktop layout, show the score in the main column and the part list as a column beside it, both visible at once, with the transport bar docked at the bottom and content no wider than 1440 px.

#### Scenario: Score and mixer together

- **GIVEN** a 1440 × 900 viewport with a 4-part score loaded
- **THEN** the score and all four part cards are visible without scrolling the page

### Requirement: Score viewer fits and stays stable

The system SHALL render the score to the width of its container, re-render it only when the file or the container's width changes, and let the user show or hide it from the top bar in every layout.

#### Scenario: Rotation re-flows the score

- **WHEN** the score pane's width changes from 390 px to 560 px
- **THEN** the score is re-rendered to 560 px wide once

#### Scenario: Playback does not re-render the score

- **GIVEN** the score is shown and playback is running
- **THEN** the score is not re-rendered while the position changes

### Requirement: Empty state leads to upload

The system SHALL, when no score is loaded, show one primary "Upload MusicXML" action, a one-line explanation of what a MusicXML file is, and a link to load a sample score; on desktop it SHALL also accept a file dropped anywhere on the page.

#### Scenario: First visit

- **GIVEN** the app has loaded and no score is uploaded
- **THEN** the "Upload MusicXML" button is the most prominent control on the page

#### Scenario: Drop a file on desktop

- **WHEN** the user drops a `.musicxml` file on the page
- **THEN** it is loaded exactly as if chosen with the upload button

### Requirement: One status area

The system SHALL show app loading, voice loading, audio generation progress (parts ready out of total) and errors in one status area in the top bar, and SHALL announce changes to screen readers without moving focus.

#### Scenario: Generating

- **GIVEN** a 4-part score with 1 part ready
- **THEN** the status reads "Generating audio · 1 of 4 parts ready"

#### Scenario: Voice failed

- **WHEN** a voice fails to load
- **THEN** the status shows an error with a "Retry" action and a screen reader announces it

#### Scenario: Singer failed to load

- **WHEN** the singer (the synthesis module) fails to start
- **THEN** the status shows an error with a "Retry" action instead of loading forever, uploading stays unavailable, and Retry starts the singer again

### Requirement: Transport bar placement is the same in every layout

The system SHALL dock the transport bar at the bottom of the viewport, above the bottom safe area, in every layout, with its controls in the same order.

#### Scenario: Same place after rotation

- **WHEN** the viewport changes between phone portrait, phone landscape and desktop
- **THEN** the transport bar stays docked at the bottom with play/pause in the same position relative to the other controls
