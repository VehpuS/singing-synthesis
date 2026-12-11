## Purpose

Play every synthesized part of an uploaded score together, in sync, on phones and desktops, with a per-part mix, so a singer can rehearse with the whole choir or with their own part emphasized.

## ADDED Requirements

### Requirement: Parts play in sync from one position

The system SHALL play every part whose audio is ready from one shared score position, starting all parts at the same instant, so that no part leads or lags another by more than 10 ms.

#### Scenario: All parts start together

- **GIVEN** a score whose parts all have generated audio
- **WHEN** the user starts playback
- **THEN** every part starts at the same score position at the same instant
- **AND** the shared position advances while playing

#### Scenario: Seeking keeps parts together

- **GIVEN** playback is running
- **WHEN** the user seeks to 0:42
- **THEN** every part continues from 0:42 at the same instant
- **AND** the shared position reads 0:42

#### Scenario: Pause and resume keep the position

- **GIVEN** playback is running at 1:05
- **WHEN** the user pauses and later resumes
- **THEN** every part resumes from 1:05 together

### Requirement: Playback ends at the end of the score

The system SHALL treat the longest part as the score length, stop all parts when the position reaches it, and return the transport to a stopped state at the start.

#### Scenario: Reaching the end

- **WHEN** the position reaches the end of the longest part
- **THEN** playback stops, the position returns to 0:00 and the transport shows play

### Requirement: Parts that change are replaced without losing the place

The system SHALL replace a part's audio when it is regenerated (lyrics edited or voice changed) and keep the shared position; while a part is regenerating it SHALL be silent and the others SHALL keep playing.

#### Scenario: Voice changed during playback

- **GIVEN** playback is running at 0:30
- **WHEN** the user changes the voice of part 2
- **THEN** the other parts keep playing and part 2 is silent until its new audio is ready
- **AND** part 2 then joins at the current position, in sync

#### Scenario: New score uploaded

- **WHEN** the user uploads another score
- **THEN** playback stops and every part of the previous score is released

### Requirement: Per-part volume, mute and solo

The system SHALL let each part's volume be set from 0 to 100%, muted and soloed; while any part is soloed only soloed, unmuted parts SHALL be audible. Changes SHALL apply within 50 ms, without clicks and without restarting playback, on every supported browser including iOS Safari.

#### Scenario: Solo one part

- **GIVEN** four parts are playing
- **WHEN** the user solos the alto part
- **THEN** only the alto part is audible and playback does not restart

#### Scenario: Mute while soloing

- **GIVEN** the alto and tenor parts are soloed
- **WHEN** the user mutes the tenor part
- **THEN** only the alto part is audible

#### Scenario: Volume on iPhone

- **GIVEN** the app is open in Safari on an iPhone
- **WHEN** the user lowers the soprano part to 30%
- **THEN** the soprano part plays quieter than the others

### Requirement: Audio unlocks from the user's tap

The system SHALL start audio output from inside the user's tap or key press on play, so that the first press always produces sound on iOS Safari and Android Chrome; if the browser still refuses, the transport SHALL show paused and say that a tap on play is needed.

#### Scenario: First play on iPhone

- **GIVEN** the page was just loaded on an iPhone and no audio has played
- **WHEN** the user taps play once
- **THEN** all parts are audible

#### Scenario: Browser refuses to start

- **WHEN** the browser refuses to start audio
- **THEN** the transport shows paused with the message "Tap play to start audio"
- **AND** no unhandled error is raised

### Requirement: Rehearsal audio is not silenced by the ring switch

The system SHALL request media playback audio behavior where the browser supports it, so that on iPhone the ring/silent switch does not mute playback started by the user.

#### Scenario: Silent mode on

- **GIVEN** an iPhone with the ring/silent switch set to silent
- **WHEN** the user taps play
- **THEN** the parts are audible through the speaker

### Requirement: Interruptions leave a consistent paused state

The system SHALL, when the operating system interrupts or suspends audio (a call, Siri, another app's audio), show the transport paused at the position reached, and SHALL resume all parts together on the next play.

#### Scenario: Phone call

- **GIVEN** playback is running at 1:10
- **WHEN** a call interrupts the audio and later ends
- **THEN** the transport shows paused near 1:10
- **AND** pressing play resumes all parts together from there

### Requirement: Background and lock-screen control

The system SHALL publish the score title, duration and position to the operating system's media controls and SHALL respond to their play, pause, seek and stop commands; playback started by the user SHALL continue when the screen locks or the tab is hidden where the browser allows media to play in the background.

#### Scenario: Lock screen

- **GIVEN** playback is running on a phone
- **WHEN** the user locks the screen
- **THEN** audio continues and the lock screen shows the score title with play/pause

#### Scenario: Headset button

- **WHEN** the user presses the headset play/pause button
- **THEN** playback toggles as if the transport's play/pause were pressed

### Requirement: Memory stays within phone limits

The system SHALL play a score of 8 parts and 5 minutes on a phone with 3 GB of memory without the page reloading or audio failing.

#### Scenario: Large score on an older phone

- **GIVEN** an 8-part, 5-minute score on a phone with 3 GB of memory
- **WHEN** all parts are generated and the user plays through to the end
- **THEN** playback completes without a page reload
