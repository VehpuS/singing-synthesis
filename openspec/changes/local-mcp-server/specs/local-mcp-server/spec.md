## ADDED Requirements

### Requirement: A command line sings a score to files

The system SHALL provide a `musicxml-singer` command that lists a MusicXML file's parts (`parts`) and sings its parts to one WAV file each in a folder the user names (`sing`), with the same part names, voices, languages and lyrics choices as the web app, and an optional mixdown.

#### Scenario: Singing the choir sample

- **GIVEN** the choir sample saved as `satb-short.musicxml`
- **WHEN** the user runs `npx musicxml-singer sing satb-short.musicxml --out parts`
- **THEN** `parts/` holds four WAV files named as the app's part menu names them, each as long as the page's audio for that part within 20 ms

#### Scenario: A file it can't read

- **WHEN** the user passes a compressed `.mxl` file or a file over 5 MB
- **THEN** the command exits with an error that says why, as the page does, and writes nothing

### Requirement: A local MCP server offers the same singing

The system SHALL start an MCP server over stdio with `musicxml-singer mcp`, offering `read_score` (read-only) and `sing_score`, which take the score's path and, for `sing_score`, an output folder and per-part choices, and return the parts, files written and failures.

#### Scenario: An agent sings a score in a folder

- **GIVEN** an agent host started the server with `npx -y musicxml-singer mcp`
- **WHEN** the agent calls `sing_score` with a score's path and an output folder
- **THEN** the result lists one file per part with its duration, and the files are in that folder

### Requirement: It reads, writes and downloads only what it is asked to

The system SHALL read only the score file named, write only new files inside the output folder named (unless asked to overwrite), and download only the OddVoices voices a call asks for, only from the app's live site, checked against a pinned SHA-256 and cached.

#### Scenario: A file outside the output folder

- **WHEN** a part's file name or the mixdown would resolve outside the output folder
- **THEN** the call fails and writes nothing

#### Scenario: Offline

- **GIVEN** `--offline`, or its environment variable for MCP hosts
- **WHEN** a call asks for a voice that isn't cached
- **THEN** it fails with a message naming the voice and its size, and downloads nothing

### Requirement: The server is listed where agents look

The system SHALL publish the package to npm and the server to the MCP Registry under one name, and the app's catalog entries, `agents.md`, `llms.txt`, Agent Skill and Claude Code plugin SHALL point to it.

#### Scenario: The catalog lists the server

- **WHEN** the discovery check reads the live catalog
- **THEN** the app's entry lists the MCP server with its registry name and npm package
