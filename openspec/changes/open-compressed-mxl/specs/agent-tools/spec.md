## ADDED Requirements

### Requirement: Loading compressed scores from a web address

`load_score_from_url` SHALL open an address that serves a compressed .mxl file as an upload of that file does, with the same 5 MB limit on what it downloads, and SHALL fail with the upload's message when the file can't be opened. `load_musicxml` SHALL keep taking uncompressed MusicXML text only, and its description SHALL say that an .mxl file is given by its address or uploaded by the user.

#### Scenario: An .mxl address

- **WHEN** an agent calls `load_score_from_url` with an https address serving an .mxl file the site lets other pages read
- **THEN** the page shows its parts, and the result is the score summary `get_score` returns

#### Scenario: A damaged .mxl address

- **WHEN** an agent calls `load_score_from_url` with an address serving a damaged .mxl file
- **THEN** the call fails with the message an upload of that file shows
