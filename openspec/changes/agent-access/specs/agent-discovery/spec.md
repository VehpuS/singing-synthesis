## ADDED Requirements

### Requirement: The page describes the app without JavaScript

The system SHALL serve, inside the page's root element, a plain-HTML description of the app (what it does, its singing engines, how many lyrics languages Sinsy sings, how to use it, that nothing is uploaded, and links to the markdown pages, the source code and the license), which the app replaces when it starts. The description SHALL meet WCAG 2.2 AA in both colour schemes at phone portrait, phone landscape and desktop.

#### Scenario: A fetcher that runs no JavaScript

- **GIVEN** the built site
- **WHEN** the page is loaded with JavaScript disabled
- **THEN** it shows one level-one heading naming the app, the list of features with the number of lyrics languages from `languages.json`, the steps to use it, and links to `about.md`, `use.md`, `agents.md`, the source repository and the license

#### Scenario: People see the app, not the description

- **GIVEN** JavaScript is enabled
- **WHEN** the app has started
- **THEN** the description is no longer in the page and the empty state is shown

#### Scenario: The description while loading is accessible

- **WHEN** axe checks the page with JavaScript disabled, in light and dark schemes, at 390 × 844, 844 × 390 and 1440 × 900
- **THEN** it reports no violations and nothing scrolls sideways

### Requirement: Structured data

The page SHALL carry schema.org `WebApplication` JSON-LD giving the app's name, description, address, that it is free, its browser requirements, its license and its source code.

#### Scenario: JSON-LD matches the page

- **WHEN** the built `index.html` is parsed
- **THEN** it has exactly one `application/ld+json` script whose `@type` is `WebApplication`, and its `name` and `description` equal the page's title and meta description

### Requirement: llms.txt and markdown pages

The site SHALL serve `llms.txt` at its root path, following the llms.txt format (a level-one heading, a blockquote summary, and link lists), linking `about.md`, `use.md` and `agents.md`, all served from the same path. `agents.md` SHALL list every in-page tool with its description.

#### Scenario: The links resolve

- **WHEN** the generated files are checked
- **THEN** every link in `llms.txt` points to a file in the build, and every tool registered by the app is named in `agents.md`

### Requirement: Sitemap and crawler policy

The site SHALL serve `sitemap.xml` listing the page and the markdown pages, SHALL link it from the page, and SHALL state its crawler policy in a `robots` meta tag. Where the site is served from a host root it controls (design, Decision 1), the same policy and a `Sitemap:` line SHALL be served at `/robots.txt`.

#### Scenario: Under the project path

- **GIVEN** the site is served at `/singing-synthesis/`
- **THEN** `sitemap.xml` is served there, the page links it, and the page has a `robots` meta tag allowing indexing

### Requirement: Agent catalog and skill

The build SHALL produce an Agentic Resource Discovery manifest (`ard.json`) and an AI catalog (`ai-catalog.json`) describing what the app offers agents (the web app, its in-page tools, the markdown docs and an Agent Skill), naming no server, and an Agent Skill (`SKILL.md`) that tells an agent how to use the app and what it can't do. The catalog files SHALL be served from `/.well-known/` at a host root only where the user has chosen one (design, Decision 1).

#### Scenario: The catalog points only at static files

- **WHEN** the generated catalog is checked
- **THEN** it parses as JSON, every URL in it is an `https` URL on the site that resolves to a file in the build, and it lists no MCP server, API or sign-in

### Requirement: One source for agent-facing text

Every agent-facing file (the HTML description, JSON-LD, `llms.txt`, the markdown pages, `sitemap.xml`, the catalog files and `SKILL.md`) SHALL be generated from one source, and the checked-in copies SHALL match what the generator writes.

#### Scenario: A stale file fails the tests

- **GIVEN** a fact in the source changes and the generated files are not rewritten
- **WHEN** the unit tests run
- **THEN** a test fails naming the stale file

### Requirement: Served from the deployed path

The deployed site SHALL serve each agent-facing file under its base path with a fitting content type (`text/plain` for `llms.txt`, `text/markdown` or `text/plain` for `.md`, `application/xml` or `text/xml` for the sitemap, `application/json` for JSON).

#### Scenario: Deploy gate

- **GIVEN** the Pages build served under `/singing-synthesis/`
- **WHEN** the `@deploy` scenarios run
- **THEN** each file loads with status 200 and an expected content type
