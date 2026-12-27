## ADDED Requirements

### Requirement: The top bar shows the whole name

The top bar SHALL show the app's whole name in every layout from 320 px wide. In phone portrait the status SHALL be on a line of its own under the name, in a bar that is 56 px tall at the normal text size and grows with larger text.

#### Scenario: Parts being sung on a phone

- **GIVEN** the app at 390 × 844 with a four-part score
- **WHEN** two parts are ready
- **THEN** the top bar shows "Score Singer" uncut, and under it a status that shows how many parts are ready

#### Scenario: Large text

- **GIVEN** 390 × 844 with the browser's text at 200%
- **THEN** the name and the status don't overlap, and the page doesn't scroll sideways
