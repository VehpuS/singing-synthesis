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

The site SHALL serve `sitemap.xml` listing the page and the markdown pages, SHALL link it from the page, and SHALL state its crawler policy in a `robots` meta tag. The site SHALL also provide its block for the host's `/robots.txt` (served from the `VehpuS.github.io` repo, design Decision 1): rules only for paths under its own base path and its `Sitemap:` line, between comment lines naming the site.

#### Scenario: Under the project path

- **GIVEN** the site is served at `/singing-synthesis/`
- **THEN** `sitemap.xml` is served there, the page links it, and the page has a `robots` meta tag allowing indexing

#### Scenario: The root block stays in its lane

- **WHEN** the site's robots.txt block is generated
- **THEN** every `Allow` and `Disallow` path in it starts with `/singing-synthesis/`, and it names the site's sitemap

### Requirement: Agent catalog

The site SHALL serve an AI catalog (`ai-catalog.json`) and an Agentic Resource Discovery manifest (`ard.json`) under its own base path, linked from the page, listing what the app offers agents (the web app, its in-page tools, the markdown docs and the Agent Skill) and naming no server. It SHALL also provide one nested-catalog entry pointing to them for the host's `/.well-known/ai-catalog.json` (design, Decision 1).

#### Scenario: The catalog points only at static files

- **WHEN** the generated catalog is checked
- **THEN** it parses as JSON, every URL in it is an `https` URL on the site that resolves to a file in the build, and it lists no MCP server, API or sign-in

#### Scenario: The root entry points to the site's own catalog

- **WHEN** the site's entry for the host's catalog is generated
- **THEN** it has type `application/ai-catalog+json` and its URL is the site's own `ai-catalog.json` under `/singing-synthesis/`

### Requirement: Agent Skill

The site SHALL serve an Agent Skill (`SKILL.md`) that tells an agent how to use the app, with and without WebMCP, and what it can't do.

#### Scenario: The skill names every tool

- **WHEN** the generated `SKILL.md` is checked
- **THEN** it has the Agent Skills front matter (name, description) and names every tool the app registers

### Requirement: The Agent Skill is published three ways

The project SHALL publish the skill in the repository at `skills/singing-synthesis/SKILL.md` (so it can be copied or installed with `npx skills add VehpuS/singing-synthesis`), and at a versioned URL under the site that the host's `/.well-known/agent-skills/index.json` lists with its SHA-256 digest. Each released version's file SHALL stay served unchanged, and a change to the skill's content SHALL come with a new version.

#### Scenario: A new version

- **GIVEN** the skill's text changes and its version goes from 1.0.0 to 1.1.0
- **WHEN** the change reaches `main`
- **THEN** the publishing workflow serves `skills/singing-synthesis/1.1.0/SKILL.md` on the site, keeps 1.0.0 served, writes this site's index entry with 1.1.0's digest, and tags `skill-v1.1.0`

#### Scenario: A change without a new version

- **GIVEN** the skill's text changes and its version stays the same
- **WHEN** the unit tests run
- **THEN** a test fails saying the skill needs a new version

#### Scenario: The digest matches what is served

- **WHEN** the discovery check follows the host's skills index to this site's entry
- **THEN** the file at its URL has exactly the digest the index gives, and its name and description equal the entry's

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

### Requirement: Discovery files are checked end to end

The project SHALL check, before each deploy, after each deploy and daily, that an agent starting at the host's root can follow robots.txt, the sitemap, llms.txt and the root catalog to every agent-facing file of this site, that crawlers the policy allows are allowed to fetch them, and that each answers 200 with a fitting content type and parses. A failure SHALL name the file and the step.

#### Scenario: A broken nested catalog link fails the gate

- **GIVEN** the root catalog's entry for this site points to a path that doesn't exist
- **WHEN** the discovery check runs in the deploy gate
- **THEN** it fails, naming the root `ai-catalog.json` and the missing URL, and the build is not uploaded

#### Scenario: A robots rule that hides the app

- **GIVEN** a block in the root robots.txt disallows `/singing-synthesis/` for a crawler the policy allows
- **WHEN** the discovery check runs
- **THEN** it fails, naming the crawler and the rule

#### Scenario: The live site, daily

- **GIVEN** the site and the root repo are deployed
- **WHEN** the daily check runs against `https://vehpus.github.io`
- **THEN** it passes, or the workflow fails with the broken step

### Requirement: A skills-only plugin for agent stores

The project SHALL keep a plugin folder that packages the Agent Skill for Anthropic's directory and ChatGPT's, with no server, generated from the same source as the skill, and SHALL serve a privacy page saying what the app collects.

#### Scenario: The plugin's skill matches the published skill

- **WHEN** the unit tests run
- **THEN** the skill inside the plugin folder is byte-identical to `skills/singing-synthesis/SKILL.md`, and each manifest parses and names that skill

#### Scenario: The privacy page is reachable

- **WHEN** the discovery check runs
- **THEN** `privacy.md` answers 200 and is linked from the page and from `llms.txt`

### Requirement: A website-only poppy.json at the host root

The host SHALL serve `/.well-known/poppy.json` with protocol version 1.0, an organization whose domain is the serving host, and a `web` object with no browser-session endpoint and no `auth`, so personal agents browse signed out.

#### Scenario: Valid and served without a cross-host redirect

- **WHEN** the discovery check fetches `https://vehpus.github.io/.well-known/poppy.json`
- **THEN** it answers 200 as JSON at exactly that path, `organization.domain` is `vehpus.github.io`, and it has `web` and no `auth`
