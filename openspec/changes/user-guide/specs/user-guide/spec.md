## ADDED Requirements

### Requirement: The app has a Help guide for people

The system SHALL offer a Help guide, opened from a Help button in the top bar on every layout and from a "How it works" link in the empty state. The guide SHALL list its sections at the top and cover, in this order: getting started, parts and voices, lyrics and languages, playing and mixing, saving parts, pronunciation, troubleshooting, and using the app with an AI agent. It SHALL meet WCAG 2.2 AA in both colour schemes at phone portrait, phone landscape and desktop.

#### Scenario: Opening the guide from the top bar

- **GIVEN** the app at 390 × 844, 844 × 390 or 1440 × 900, with or without a score
- **WHEN** the user activates the button named "Help"
- **THEN** a dialog titled "Help" opens (full screen on phones), focus moves to its title, it lists the eight sections as links, and nothing behind it scrolls

#### Scenario: Opening the guide from the empty state

- **GIVEN** no score is loaded
- **WHEN** the user activates "How it works"
- **THEN** the Help dialog opens at its first section

#### Scenario: Closing returns focus

- **WHEN** the user closes the guide with Close or Escape
- **THEN** focus returns to the control that opened it, and the address has no `#help` hash

#### Scenario: The guide is accessible

- **WHEN** axe checks the open guide in light and dark schemes at the three viewports
- **THEN** it reports no violations, every section is a heading, and nothing scrolls sideways except the phoneme table's own box

### Requirement: The app points people to paid voices that pay their singers

The system SHALL say, in the empty state, About and the Help guide, that some paid voices sound better and pay their singers, and encourage people who can afford one to support human artists. The guide SHALL name each service only for what that service's own site says about paying its singers. The agent files and the skill SHALL name none.

#### Scenario: From the empty state to the guide

- **GIVEN** no score is loaded
- **WHEN** the user activates "Support human artists"
- **THEN** the guide opens with focus on "Better voices that pay their singers"

### Requirement: The guide names the app's controls as the app does

The guide SHALL name each control by the label the app shows or the accessible name it has, and the numbers it gives (languages Sinsy sings, sample ids) SHALL come from the same sources the app uses.

#### Scenario: A renamed control

- **GIVEN** a control the guide names in bold is renamed in the app
- **WHEN** the unit tests run
- **THEN** a test fails naming the guide's text and the missing label

### Requirement: Deep links open the guide

A link to the app with `#help` SHALL open the guide, and `#help-<section id>` SHALL open it at that section with focus on the section's heading.

#### Scenario: A link to a section

- **WHEN** the app is opened at `#help-languages`
- **THEN** the guide is open and focus is on the "Lyrics and languages" heading

#### Scenario: With a sample link

- **WHEN** the app is opened at `?sample=satb-short#help`
- **THEN** the sample loads and the guide is open over it

### Requirement: The guide points agents to the agent instructions

The guide's last section SHALL say, in a few lines for people, how an AI agent can use the app, and link to `agents.md`, `llms.txt` and the Agent Skill's `SKILL.md`. The same text SHALL be in `use.md`. The no-JavaScript description in `index.html` SHALL carry a short "Using it with an AI agent" list with those links and a link to the in-app guide, and the page's head SHALL link `use.md` with `rel="help"`.

#### Scenario: An agent that runs no JavaScript

- **GIVEN** the built site
- **WHEN** the page is read without running scripts
- **THEN** it has links to `agents.md`, `llms.txt`, the skill's `SKILL.md` and `./#help`, and a `<link rel="help">` to `use.md`

### Requirement: use.md is the guide in markdown

`use.md` SHALL be generated from the same source as the in-app guide, with every section except the phoneme table, and keep its list of samples with their links.

#### Scenario: The two can't drift

- **WHEN** `npm run agent-docs` has run and the agent-docs tests run
- **THEN** every section title and step in the guide's source appears in `use.md`, and the staleness test fails if `use.md` was not regenerated
