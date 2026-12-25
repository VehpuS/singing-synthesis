## ADDED Requirements

### Requirement: Loading UTAU and OpenUtau songs from a web address

`load_score_from_url` SHALL open an address that serves a .ust or .ustx file as an upload of that file does, with the same 5 MB limit on what it downloads, and SHALL fail with the upload's message when the file can't be opened. When the song has something the app leaves out, the result's `import_note` SHALL hold the sentence the page shows; for any other score the field SHALL be absent.

#### Scenario: An OpenUtau project's address

- **WHEN** an agent calls `load_score_from_url` with an https address serving a .ustx file the site lets other pages read
- **THEN** the page shows its parts, and the result is the score summary `get_score` returns

#### Scenario: What was left out

- **WHEN** the project has vibrato
- **THEN** the result's `import_note` says vibrato isn't used, in the words the page shows
