## ADDED Requirements

### Requirement: Loading MuseScore scores from a web address

`load_score_from_url` SHALL open an address that serves a .mscz or .mscx file as an upload of that file does, with the same 5 MB limit on what it downloads, and SHALL fail with the upload's message when the file can't be opened.

#### Scenario: A MuseScore file's address

- **WHEN** an agent calls `load_score_from_url` with an https address serving a .mscz file the site lets other pages read
- **THEN** the page shows its parts, and the result is the score summary `get_score` returns
