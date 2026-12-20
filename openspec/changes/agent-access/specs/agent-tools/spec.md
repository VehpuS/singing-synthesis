## ADDED Requirements

### Requirement: Tools only where the browser offers WebMCP

The system SHALL register its tools through WebMCP (`document.modelContext`) when the browser provides it, and SHALL behave exactly as before when it doesn't.

#### Scenario: A browser without WebMCP

- **GIVEN** `document.modelContext` is undefined
- **WHEN** the app starts and a score is loaded
- **THEN** no error is logged and the app works as it did before this change

#### Scenario: A browser with WebMCP

- **GIVEN** `document.modelContext` is provided
- **WHEN** the app starts with no score loaded
- **THEN** `list_samples`, `load_sample` and `load_musicxml` are registered, and the tools that need a score are not

### Requirement: Tools follow what the page can do

The system SHALL offer the score tools (`get_score`, `set_part_voice`, `set_lyrics_language`, `set_part_mix`, `control_playback`) only while a score is loaded, and `download_part_audio` only while at least one part's audio is ready, and SHALL unregister tools when their condition ends or the app unmounts.

#### Scenario: Loading a score adds the score tools

- **GIVEN** WebMCP is provided and no score is loaded
- **WHEN** a score is loaded, by a person or by `load_sample`
- **THEN** the score tools are registered

### Requirement: Loading scores

`load_sample` SHALL load a sample by the id `list_samples` returns, with the sample's voice, as the empty state does. `load_musicxml` SHALL load MusicXML text as an upload does, with the same error messages, and SHALL refuse text over 5 MB with an error. Both SHALL resolve after the parts are listed in the page and SHALL return each part's id and name.

#### Scenario: Load the Hebrew demo

- **GIVEN** no score is loaded
- **WHEN** an agent calls `load_sample` with the Hebrew demo's id
- **THEN** the page shows the Hebrew demo with its part on "sinsy", and the result lists that part's id and name

#### Scenario: Not MusicXML

- **WHEN** an agent calls `load_musicxml` with text that isn't MusicXML
- **THEN** the result is `{ "error": … }` with the same message an upload shows, and the page shows that error

### Requirement: Reading the score's state

`get_score` SHALL return the score's title and lyrics language (and whether it was guessed), each part's id, name, voice, own lyrics language if any, status (generating, ready or failed), mute, solo, volume and length, and the playback state and position. It SHALL be marked read-only and as returning untrusted content.

#### Scenario: After switching a part

- **GIVEN** the choir sample is loaded and every part is ready
- **WHEN** the bass is switched to "sinsy" and its audio is ready
- **THEN** `get_score` reports the bass with voice "sinsy" and status "ready"

### Requirement: Changing parts resolves with the outcome

`set_part_voice` and `set_lyrics_language` SHALL change the same state as the Voice menu and the lyrics language controls, and SHALL resolve when every part they made sing again is ready or failed, returning each one's status; cancelling the call SHALL stop waiting without undoing the change. `set_part_mix` SHALL change mute, solo and volume as the part's controls do.

#### Scenario: Switch a part to Sinsy

- **GIVEN** the choir sample is loaded
- **WHEN** an agent calls `set_part_voice` for the bass with "sinsy"
- **THEN** the bass's Voice control reads "sinsy", the call resolves once the bass is ready, and the result says "ready"

#### Scenario: A language for an oddvoices part

- **WHEN** an agent calls `set_lyrics_language` for a part sung by an oddvoices voice
- **THEN** the result is `{ "error": … }` saying the part's voice sings English letters only, and nothing changes

#### Scenario: An unknown part

- **WHEN** an agent names a part that isn't in the score, or a name two parts share
- **THEN** the result is `{ "error": … }` listing the parts' ids and names

### Requirement: Playback and downloads

`control_playback` SHALL play, pause, stop and seek as the transport does and return the state and position; when the browser blocks audio until the user interacts, it SHALL return an error saying the user needs to press Play once. `download_part_audio` SHALL start the same download as the part's menu (WAV or JSON) and return the file name, not the file's bytes.

#### Scenario: Play from the start

- **GIVEN** a loaded score with every part ready and audio allowed
- **WHEN** an agent calls `control_playback` with "play"
- **THEN** the transport shows playing and the result says "playing" with the position

#### Scenario: Download a part

- **GIVEN** the soprano is ready
- **WHEN** an agent calls `download_part_audio` for the soprano with "wav"
- **THEN** the browser downloads the same file the part menu offers, and the result gives its file name

### Requirement: The agent's actions show in the UI

Every change a tool makes SHALL appear in the same controls a person uses and be announced by the status area as the same change made by a click would be, at phone portrait, phone landscape and desktop, without changing which pane or panel is shown.

#### Scenario: Mute from a tool in phone portrait

- **GIVEN** a loaded score at 390 × 844
- **WHEN** an agent calls `set_part_mix` muting the alto
- **THEN** the alto's mute control is pressed, and the pane shown before the call is still shown
