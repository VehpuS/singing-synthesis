# Tasks

All commands run in `musicxml-singer-with-oddvoices`. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint.

## 1. Real-device spike

Deferred: see Follow-ups (D.1). The engine plays directly to `context.destination` with `audioSession.type = "playback"` (design Decision 4), which needs no spike.

## 2. Engine core

- [x] 2.1 WAV reader (`src/playback/wav.ts`): parse RIFF header, expose rate, channels, frame count and an Int16 view without copying; chunk-to-Float32 conversion; unit tests with generated WAVs including odd chunk ordering and a truncated file (rejects with a clear error)
  - `readWav(bytes)` returns `{ sampleRate, channels, frames, samples: Int16Array }` (a view; a copy only when the data sits at an odd byte offset) and throws `WavError` for non-16-bit-PCM, missing chunks or a truncated chunk; `pcmToFloat32(wav, startFrame, frameCount)` gives one Float32Array per channel, silent past the end; `wavDuration`. Only 16-bit PCM, which is what oddvoices and the fake client write. 9 unit tests in `wav.test.ts`.
- [x] 2.2 Mix rules (`src/playback/mix.ts`): effective gain per part from volume / mute / solo; unit tests for the spec's solo and mute scenarios
  - `effectiveGains(Map<id, { volume, muted, soloed }>)` → gain per part: muted is silent; while any part is soloed only soloed, unmuted parts sound; an audible part plays at its volume clamped to 0..1 (NaN → 0). If every soloed part is muted, all parts are silent (the spec's rule taken literally). 7 unit tests in `mix.test.ts`.
- [x] 2.3 Engine (`src/playback/engine.ts`) with injected context factory: load/unload, play/pause/stop/seek, shared start time, chunk scheduler with 20 s chunks and 40 s lookahead, end-of-score stop, full-buffer fallback when the sample rate is rejected; unit tests against a fake context with a manual clock (all parts' first `start()` share one time; seek restarts all at one offset; end resets to 0)
  - `PlaybackEngine<Id>` (`engine.ts`): `load(id, wavBytes)` / `unload` / `has`, `play` / `pause` / `stop` / `seek`, `getPosition()`, `duration`, `dispose()`, and `subscribe` / `getSnapshot()` (`{ state, duration }`, for `useSyncExternalStore`). Options inject `createContext`, `startTimer` (scheduler tick, 250 ms), chunk and lookahead sizes and the start delay (50 ms).
  - The context is created on the first play at the first part's WAV rate; if that throws, at the browser's rate, and then any part whose rate differs from the context's plays from one full-length buffer. Graph: chunk sources → part gain → master gain → `destination`.
  - Chunks are placed on one timeline: a source for the chunk holding the play/seek position starts at the shared start time with an offset into it, later chunks at their score time; each tick schedules chunks that begin before position + lookahead and stops at the end of the longest part. Ended sources are disconnected and released.
  - Web Audio subset in `engineTypes.ts`; fake context with a manual clock and manual timer in `testing/fakeAudioContext.ts`. 16 unit tests in `engine.test.ts`.
- [x] 2.4 Part replacement while playing (voice/lyrics change, new upload); unit tests for the spec's "Voice changed during playback" and "New score uploaded" scenarios
  - `load` while playing joins the part at the current position: each chunk is placed on the shared timeline, and one whose moment has passed starts as soon as possible (now + start delay), partway in. `unload` leaves the others playing (the part is silent while it regenerates; the provider in 4.1 unloads it then). `reset()` stops and releases every part for a new score and keeps the context. 4 unit tests.
- [x] 2.5 Gain ramps with `setTargetAtTime`; unit test that mute/solo/volume change gain without stopping sources
  - `setPartMix(id, { volume?, muted?, soloed? })` and `getPartMix(id)`; the mix is in the snapshot (`mix: Map`), kept while a part is unloaded and reloaded, cleared by `reset()`. Gains come from `effectiveGains`; only parts whose gain changes get `cancelScheduledValues` + `setTargetAtTime(target, now, 15 ms)` (95% after 45 ms, within the spec's 50 ms); a gain set before the context exists or before the part's node is created is set directly. 5 unit tests.

## 3. Mobile audio behavior

3.2 (media-stream sink) and 3.4 (Media Session) are deferred to D.1; 3.3 (interruptions) is out of scope.

- [x] 3.1 Lazy context creation and synchronous `resume()` in the play handler, with `navigator.audioSession.type = "playback"` set first where the API exists; `blocked` state with "Tap play to start audio"; unit tests with a fake context whose `resume()` rejects (no unhandled rejection) and with a stubbed `navigator.audioSession`
  - `play()` sets `audioSession.type = "playback"` (injected `audioSession`, default `navigator.audioSession`; left alone if already set, ignored if missing or if setting throws), creates the context on first use and calls `resume()` synchronously. A refused `resume()` moves a still-playing engine to `blocked` at the position it started from (sources and timer stopped, no unhandled rejection); the next `play()` tries again; a refusal after a pause is ignored. The "Tap play to start audio" text belongs to the transport bar (4.2). 7 unit tests.

## 4. React integration and transport bar

- [x] 4.1 `PlaybackProvider` / `usePlayback()` wired to `audioOutputs` in `App`; position via `requestAnimationFrame` only while playing; component test that loading/unloading follows `audioOutputs`
  - `PlaybackProvider` (`src/playback/PlaybackProvider.tsx`) takes `audioOutputs`, `regeneratingParts` and `scoreVersion`: it loads each part that has audio (part index as id), reloads only parts whose bytes changed, unloads parts that are gone or regenerating (silent until the new audio arrives), resets the engine when `scoreVersion` changes, warns and leaves out bytes it can't read, and disposes the engine on unmount. `usePlayback()` (`useSyncExternalStore` on the engine) and `usePlaybackPosition()` (animation frames only while playing; engine changes otherwise) in `usePlayback.ts`.
  - `useGenerateAudio` now reports `regeneratingParts` (a part that has audio and is generating new audio; cleared on success or failure). `App` wraps everything in the provider and bumps `scoreVersion` on each upload. The old media controls still drive the per-part players until 4.2/4.4.
  - Tests: 8 in `PlaybackProvider.test.tsx`, 2 more in `useGenerateAudio.test.tsx`. Fast lane in Chromium unchanged (48 passed).
- [x] 4.2 `TransportBar` component (play/pause toggle, stop, back/forward 5 s, position slider with `aria-valuetext`, elapsed/total) replacing `MediaControls` in the toolbar; rewrite `MediaControls.test.tsx` as `TransportBar.test.tsx` covering names, toggle state, disabled-before-ready
  - Done together with 4.4 and the page-object part of 4.5: replacing the transport and the per-part players breaks the page object's controls and its `<audio>`-based positions, so the three land in one slice to keep the browser suite green.
  - `src/components/TransportBar/`: a group named "Playback" with "Back 5 seconds", "Play"/"Pause" (one toggle; `play()` runs inside the click), "Forward 5 seconds", "Stop" (all `IconButton`s ≥ 44 × 44 px), a "Position" slider (step 1 s, `aria-valuetext` "1:30 of 3:05", seeks on release, thumb hit area 44 px), and "m:ss / m:ss" (hidden from screen readers; the slider says the same). Disabled with "Audio is being generated…" until a part is ready (since responsive-layout-and-design-tokens F.3 it is disabled without a message; the status area shows the progress); "Tap play to start audio" when blocked (a status region). Shown once a score is uploaded. `formatTime` in `src/playback/time.ts`.
  - `MediaControls` and its test removed; `TransportBar.test.tsx` (7 tests) covers names, the toggle, disabled-before-ready, stop, skip clamping, slider seek and value text, and the blocked message.
- [x] 4.3 4.3 Keyboard shortcuts (Space, Left, Right) that ignore inputs, textareas, sliders, buttons; component test for the "Typing lyrics" scenario
  - `useTransportKeys` (`src/components/TransportBar/useTransportKeys.ts`), a document `keydown` listener while audio is ready: Space toggles play/pause (calling `play()` inside the key handler), Left/Right seek 5 s; skipped with modifier keys, for already-handled events, and when focus is in an input, textarea, select, button, link, contenteditable or an element with a slider, button, textbox, combobox, spinbutton, menuitem or option role. 6 component tests in `TransportKeys.test.tsx`.
- [x] 4.4 Remove the per-part `<audio controls>`; add `PartCurrentLyric` (binary search over `lyricsEvents`, unit-tested) and a minimal Mute / Solo pair per part with `aria-pressed`; update `PartAudio.test.tsx` / `Part.test.tsx`
  - `PartAudio` (and its test) removed. `PartPlayback` (`src/components/Part/PartPlayback.tsx`) shows Mute and Solo (`aria-pressed`, ≥ 44 × 44 px) and `PartCurrentLyric`, the syllable at the shared position while playing or paused. `timedLyrics` / `lyricAt` (`src/playback/currentLyric.ts`): a syllable lasts its duration, else until the next one (the last: 3 s); binary search. Tests: `currentLyric.test.ts` (3), `time.test.ts` (2), `PartPlayback.test.tsx` (2). `Part.test.tsx` needed no change: it renders parts without audio.
- [x] 4.5 4.5 Update the e2e page object for the transport bar and per-part Mute/Solo; verify every existing fast- and full-lane scenario (generation, playback, downloads, edits) still passes
  - Page object (`e2e/pages/app.ts`): the transport is the "Playback" group (`play`, `pause`, `stop`, `skipBack`, `skipForward`, `seek` with the slider's keyboard, `positionSlider`); `position()`, `duration()`, `isPlaying()`, `partGain()` and `playedAudioSha256()` (waits while a part has no audio loaded) read `window.__playbackDiagnostics`; `solo`, `mute`, `isPressed`, `currentLyric`. `partPositions()` is gone (one shared position); `page-object.spec.ts` and `playback-real-audio.spec.ts` updated; `playback-all-parts-sound.spec.ts` no longer skips WebKit.
  - Verified locally: unit tests, Chromium fast lane (48 passed, 1 expected failure), full lane (48 passed). Removing the per-part players made the full lane's voice select reachable at 390 px, so the two `edits-regenerate.spec.ts` `test.fail` marks were removed (both pass on `full-chromium-phone-portrait`, the @nightly one with `E2E_NIGHTLY=1`); the fast-lane mark stays with a new reason (responsive F.1 note). WebKit runs in CI.
- [x] 4.6 4.6 Browser scenarios: `playback-sync.spec.ts` (all parts scheduled at one start time after play and after seek, via diagnostics, and all part tones heard in the same window via the output probe's Web Audio path), `playback-mix.spec.ts` (solo/mute effective gains and the soloed tone alone heard), `transport-keyboard.spec.ts`, `transport-touch-targets.spec.ts` (≥ 44 × 44 px on all projects); verify all pass on the three projects
  - The engine records each part's first start since the last play, seek or join (`partStarts()`: context time and score time), exposed as `partStarts` in the diagnostics. Writing `playback-sync.spec.ts` found a real bug: a just-created Chromium context's clock moved by one render quantum (23 ms) during `play()`, so every part started 23 ms into the score; a play or seek now places its chunks from the shared start time (unit test "starts from the very beginning even if the context's clock moves while play() schedules").
  - `playback-sync.spec.ts` (one start time and score time for all parts after play and after a seek while playing; all four tones heard together each time), `playback-mix.spec.ts` (solo Alto: effective gains 1/0/0/0 and only Alto's tone heard; then mute Alto: silence; the parts' start unchanged, so nothing restarted), `transport-keyboard.spec.ts` (Space plays/pauses, Right seeks, Space in the lyrics editor types a space; every transport control reached with Tab), `transport-touch-targets.spec.ts` (transport buttons, Mute/Solo and the slider thumb's hit area ≥ 44 × 44 px). Page object: `partStarts()`, `openLyricsEditor()`.
  - Chromium fast lane: 63 passed plus the 1 expected failure. WebKit runs in CI.

## 5. Docs

- [x] 5.1 5.1 Update `musicxml-singer-with-oddvoices/README.md` ("How playback works": engine, chunking, mobile audio session, diagnostics) and verify `npm run e2e` and `npm run e2e:full` pass as documented
  - "How playback works" in `musicxml-singer-with-oddvoices/README.md`: one engine and transport, chunking at the WAV rate with the full-buffer fallback, the phone audio session and what is not handled (lock screen, calls), regenerating parts, diagnostics. Verified on the final code: `npm run e2e:full` 49 passed; `npm run e2e` in Chromium 63 passed plus the 1 expected failure (WebKit in CI).

## 6. Manual device checks

- [ ] 6.1 iPhone (Safari, and added to the Home Screen) and Android (Chrome), real synthesis, a 4-part score: first tap plays; solo/mute/volume; seek while playing; rotate during playback (silent switch, lock screen and headset button are in D.1; calls are out of scope)
- [ ] 6.2 Memory: an 8-part, ~5-minute score on the oldest available iPhone, played to the end without a reload; record the measured memory in `design.md` and tune chunk sizes if needed

## Follow-ups

<!-- Park unrelated findings here (one line each: what, where seen, repro). -->

- [x] F.7 The position slider doesn't move while the score plays, only when it is paused (Moshe, Dec 22, in the app on his iPhone: "the seeker doesn't advance during playback, only on pause"). Find whether the transport's position updates stop while playing on iOS Safari, and check on desktop too.
  - Fixed (Moshe, Dec 22: "Start now") without an iPhone to find which of two causes it is, so both are covered in `usePlaybackPosition`: the position is also read every 250 ms, not only on animation frames, and while playing with the audio running, a position that stays put for 500 ms moves on by the page's clock until the audio clock's next reading. Unit test in `PlaybackProvider.test.tsx`. Needs Moshe's check on his iPhone.
  - Dec 22, 22:29 UTC Moshe: still frozen on the live app. The first fix moved on by the page's clock only once the audio reported itself running, which his phone evidently didn't (desktop Chromium was fine). Second fix: while playing, the position always runs on the page's clock from the engine's last new reading, and takes each new reading as it comes; no wait and no running check. Needs his check again.
  - Dec 23, 06:22 UTC Moshe: still sticks in the app saved to his Home Screen. Likely the old build still in memory (F.8); asked him to close and reopen it and say whether the time moves too.
- [ ] F.8 Show which build is running, and offer a reload when a newer one is out. An app added to the iPhone's Home Screen stays open in memory and has no reload, so it can run an old build for hours: on Dec 23 Moshe still saw the slider stick there after both F.7 fixes were live, most likely on the build he opened the night before. Put the build (commit and date) in About, and when the page comes back to the front, fetch a small version file without the cache and, if it differs, offer "A newer version is ready" with Reload.

- [ ] D.1 Deferred to a later stage (user, 2026-12-11): real-device checks and background playback.
  - Former 1.1: the real-device spike comparing direct output with `audioSession.type = "playback"` against `MediaStreamAudioDestinationNode` → `<audio>` with Media Session, on an iPhone (silent switch on, screen lock for 2 min) and an Android phone, recording sound, output route, latency and lock-screen controls. A spike page was built in PR 14 (closed unmerged): `public/spikes/audio-route.html` on branch `claude/multitrack-spike-1797003963`.
  - The real-device silent-switch check (the "Silent mode on" scenario) from 6.1.
  - Former 3.2: the media-stream `<audio>` sink, set up once and torn down on unload.
  - Former 3.4: Media Session metadata (score title from the MusicXML work title, else file name), `setPositionState` and action handlers.
  - From 6.1: lock screen 2 minutes then lock-screen pause/play; headset button.
  - When picked up, add the background and lock-screen requirement back to the `multitrack-playback` spec.

## Workflow follow-up

- Archive the change with `openspec archive multitrack-web-audio-playback` after review, so `multitrack-playback` and `playback-transport` become main specs.
