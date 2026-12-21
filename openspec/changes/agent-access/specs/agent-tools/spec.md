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
- **THEN** `load_sample` and `load_musicxml` are registered, and the tools that need a score are not

### Requirement: Tools follow what the page can do

The system SHALL offer the score tools (`get_score`, `update_parts`, `set_score_language`, `get_lyrics`, `edit_lyrics`, `control_playback`) only while a score is loaded, and `download_part` only while at least one part's audio is ready, and SHALL unregister tools when their condition ends or the app unmounts.

#### Scenario: Loading a score adds the score tools

- **GIVEN** WebMCP is provided and no score is loaded
- **WHEN** a score is loaded, by a person or by `load_sample`
- **THEN** the score tools are registered

### Requirement: Loading scores

`load_sample` SHALL load a sample by its id (an enum in the tool's input), with the sample's voice, as the empty state does. `load_musicxml` SHALL load MusicXML text as an upload does, with the same error messages, and SHALL refuse text over 5 MB with an error. Both SHALL resolve after the parts are listed in the page and SHALL return the score summary `get_score` returns.

#### Scenario: Load the Hebrew demo

- **GIVEN** no score is loaded
- **WHEN** an agent calls `load_sample` with the Hebrew demo's id
- **THEN** the page shows the Hebrew demo with its part on "sinsy", and the result lists that part by the name the page shows

#### Scenario: Not MusicXML

- **WHEN** an agent calls `load_musicxml` with text that isn't MusicXML
- **THEN** the call fails with the same message an upload shows, and the page shows that error

### Requirement: Reading the score's state

`get_score` SHALL return the score's lyrics language (and whether it was guessed), each part's unique name as the page shows it, voice, own lyrics language if any, status (generating, ready or failed, with the error), mute, solo and volume, and the playback state, position and length. It SHALL be marked read-only and as returning untrusted content.

#### Scenario: After switching a part

- **GIVEN** the choir sample is loaded and every part is ready
- **WHEN** the bass is switched to "sinsy" and its audio is ready
- **THEN** `get_score` reports the bass with voice "sinsy" and status "ready"

### Requirement: Changing parts

`update_parts` SHALL take a list of parts and, for each, change the same state as its Voice menu, lyrics language and mixer controls (mute, solo, volume), and SHALL check every entry before changing anything. `set_score_language` SHALL change the score's language as "Change lyrics language" does. Both SHALL accept a language by code or name.

#### Scenario: Two parts in one call

- **GIVEN** the choir sample is loaded
- **WHEN** an agent calls `update_parts` muting the soprano and the alto
- **THEN** both mute controls are pressed

#### Scenario: A language for an oddvoices part

- **WHEN** an agent calls `update_parts` with a lyrics language for a part sung by an oddvoices voice
- **THEN** the call fails with a message saying the part's voice sings English letters only, and nothing changes

#### Scenario: An unknown part

- **WHEN** an agent names a part that isn't in the score, or a name two parts share
- **THEN** the call fails with a message listing the parts' names, and nothing changes

### Requirement: Reading lyrics

`get_lyrics` SHALL return a part's lyrics as its "Edit lyrics" dialog shows them and whether they differ from the score's, and for a part sung by Sinsy how many syllables it sings and each word's language.

#### Scenario: A Sinsy part's words

- **GIVEN** the choir sample is loaded and the bass is sung by Sinsy
- **WHEN** an agent calls `get_lyrics` for the bass
- **THEN** the result lists the bass's words, numbered from 1, each with its language, and the syllables it sings

### Requirement: Editing lyrics

`edit_lyrics` SHALL make the changes "Edit lyrics" makes (new lyrics, "Restore generated lyrics", a language for single words of a Sinsy part), SHALL check the whole edit before changing anything, and SHALL resolve when the part is ready or failed, returning its lyrics as `get_lyrics` does.

#### Scenario: New words for a part

- **GIVEN** the choir sample is loaded
- **WHEN** an agent calls `edit_lyrics` with the alto's lyrics as "la la la"
- **THEN** the alto is sung again with those lyrics, and the call resolves with them once it is ready

#### Scenario: A word's language for an oddvoices part

- **WHEN** an agent calls `edit_lyrics` with word languages for a part sung by an oddvoices voice
- **THEN** the call fails with a message saying to set its voice to "sinsy", and nothing changes

#### Scenario: Lyrics that don't fit a Sinsy part

- **WHEN** an agent gives a Sinsy part lyrics with fewer or more syllables than it sings
- **THEN** the lyrics are saved, and the result's note is the hint the dialog shows for that count

### Requirement: Changes resolve with the outcome

`update_parts` and `set_score_language` SHALL resolve when every part they made sing again is ready or failed, returning the score summary; cancelling the call SHALL stop waiting without undoing the change.

#### Scenario: Switch a part to Sinsy

- **GIVEN** the choir sample is loaded
- **WHEN** an agent calls `update_parts` with the bass on "sinsy"
- **THEN** the bass's Voice control reads "sinsy", the call resolves once the bass is ready, and the result says "ready"

### Requirement: Playback and downloads

`control_playback` SHALL play, pause, stop and seek as the transport does and return the state and position; when the browser blocks audio until the user interacts, it SHALL fail with a message saying the user needs to press Play once. `download_part` SHALL start the same download as the part's menu (WAV or JSON) and return the file name, not the file's bytes.

#### Scenario: Play from the start

- **GIVEN** a loaded score with every part ready and audio allowed
- **WHEN** an agent calls `control_playback` with "play"
- **THEN** the transport shows playing and the result says "playing" with the position

#### Scenario: Download a part

- **GIVEN** the soprano is ready
- **WHEN** an agent calls `download_part` for the soprano with "wav"
- **THEN** the browser downloads the same file the part menu offers, and the result gives its file name

### Requirement: The agent's actions show in the UI

Every change a tool makes SHALL appear in the same controls a person uses and be announced by the status area as the same change made by a click would be, at phone portrait, phone landscape and desktop, without changing which pane or panel is shown.

#### Scenario: Mute from a tool in phone portrait

- **GIVEN** a loaded score at 390 × 844
- **WHEN** an agent calls `update_parts` muting the alto
- **THEN** the alto's mute control is pressed, and the pane shown before the call is still shown
