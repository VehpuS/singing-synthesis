# Tasks

All commands run in `musicxml-singer-with-oddvoices`. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint.

## 1. Real-device spike

The browser-test harness (fake synthesis, Playwright, output probe, page object, CI lanes) comes from `e2e-browser-tests`, which must be done first.

- [ ] 1.1 Real-device spike (throwaway page, not part of the app): 4 tones via Web Audio, routed (a) to `destination` with `navigator.audioSession.type = "playback"`, (b) through `MediaStreamAudioDestinationNode` → `<audio>` with Media Session. On an iPhone (silent switch on, screen lock for 2 min) and an Android phone, record sound/no sound, output route, latency and lock-screen controls in `design.md` Decision 4; confirm or switch to the fallback with the user
  - Page: `public/spikes/audio-route.html`, a single static file with no app code. Vite copies `public/` into the Pages build unchanged, so a phone can open it at `/singing-synthesis/spikes/audio-route.html`; a page under `e2e/spikes/` would not be deployed. Buttons: “Direct” (route a), “Through audio element” (route b: `audioSession.type` set back to `"auto"` so the element route is tested alone; Media Session metadata and play/pause/stop handlers), “Stop”. A click plays once a second and a box flashes when it should be heard (from `getOutputTimestamp`), to judge added latency by ear; the page shows context and element state, `audioSession.type`, sample rate, base/output latency, and an event log (state changes, visibility, Media Session actions) with “Copy log”.
  - The phone call is left out: the user said call handling is out of scope for this app (nothing is built for calls or the microphone). See follow-up F.2.
  - Browser checks: `e2e/spikes/audio-route.spec.ts` (fast lane): the page loads, and each route starts, runs and stops without errors.

## 2. Engine core

- [ ] 2.1 WAV reader (`src/playback/wav.ts`): parse RIFF header, expose rate, channels, frame count and an Int16 view without copying; chunk-to-Float32 conversion; unit tests with generated WAVs including odd chunk ordering and a truncated file (rejects with a clear error)
- [ ] 2.2 Mix rules (`src/playback/mix.ts`): effective gain per part from volume / mute / solo; unit tests for the spec's solo and mute scenarios
- [ ] 2.3 Engine (`src/playback/engine.ts`) with injected context factory: load/unload, play/pause/stop/seek, shared start time, chunk scheduler with 20 s chunks and 40 s lookahead, end-of-score stop, full-buffer fallback when the sample rate is rejected; unit tests against a fake context with a manual clock (all parts' first `start()` share one time; seek restarts all at one offset; end resets to 0)
- [ ] 2.4 Part replacement while playing (voice/lyrics change, new upload); unit tests for the spec's "Voice changed during playback" and "New score uploaded" scenarios
- [ ] 2.5 Gain ramps with `setTargetAtTime`; unit test that mute/solo/volume change gain without stopping sources

## 3. Mobile audio behavior

- [ ] 3.1 Lazy context creation and synchronous `resume()` in the play handler; `blocked` state with "Tap play to start audio"; unit test with a fake context whose `resume()` rejects (no unhandled rejection)
- [ ] 3.2 Audio session and output route per the outcome of 1.1 (`audioSession.type`, media-stream `<audio>` sink); unit test that the sink is set up once and torn down on unload
- [ ] 3.3 Interruption handling via `statechange` (`interrupted`/`suspended` → paused at position); unit test with a fake context that changes state mid-play
- [ ] 3.4 Media Session metadata (score title from the MusicXML work title, else file name), `setPositionState`, and action handlers; unit test with a stubbed `navigator.mediaSession`

## 4. React integration and transport bar

- [ ] 4.1 `PlaybackProvider` / `usePlayback()` wired to `audioOutputs` in `App`; position via `requestAnimationFrame` only while playing; component test that loading/unloading follows `audioOutputs`
- [ ] 4.2 `TransportBar` component (play/pause toggle, stop, back/forward 5 s, position slider with `aria-valuetext`, elapsed/total) replacing `MediaControls` in the toolbar; rewrite `MediaControls.test.tsx` as `TransportBar.test.tsx` covering names, toggle state, disabled-before-ready
- [ ] 4.3 Keyboard shortcuts (Space, Left, Right) that ignore inputs, textareas, sliders, buttons; component test for the "Typing lyrics" scenario
- [ ] 4.4 Remove the per-part `<audio controls>`; add `PartCurrentLyric` (binary search over `lyricsEvents`, unit-tested) and a minimal Mute / Solo pair per part with `aria-pressed`; update `PartAudio.test.tsx` / `Part.test.tsx`
- [ ] 4.5 Update the e2e page object for the transport bar and per-part Mute/Solo; verify every existing fast- and full-lane scenario (generation, playback, downloads, edits) still passes
- [ ] 4.6 Browser scenarios: `playback-sync.spec.ts` (all parts scheduled at one start time after play and after seek, via diagnostics, and all part tones heard in the same window via the output probe's Web Audio path), `playback-mix.spec.ts` (solo/mute effective gains and the soloed tone alone heard), `transport-keyboard.spec.ts`, `transport-touch-targets.spec.ts` (≥ 44 × 44 px on all projects); verify all pass on the three projects

## 5. Docs

- [ ] 5.1 Update `musicxml-singer-with-oddvoices/README.md` ("How playback works": engine, chunking, mobile audio session, diagnostics) and verify `npm run e2e` and `npm run e2e:full` pass as documented

## 6. Manual device checks

- [ ] 6.1 iPhone (Safari, and added to the Home Screen) and Android (Chrome), real synthesis, a 4-part score: first tap plays; silent switch on; solo/mute/volume; seek while playing; lock screen 2 minutes then lock-screen pause/play; headset button; a call mid-play; rotate during playback
- [ ] 6.2 Memory: an 8-part, ~5-minute score on the oldest available iPhone, played to the end without a reload; record the measured memory in `design.md` and tune chunk sizes if needed

## Follow-ups

<!-- Park unrelated findings here (one line each: what, where seen, repro). -->

- [ ] F.1 Remove the spike page (`public/spikes/audio-route.html`) and its checks (`e2e/spikes/`) once Decision 4 is settled, so it isn't left on the Pages site. Seen in 1.1.
- [ ] F.2 Phone calls are out of scope for this app (the user, during 1.1), but the spec's interruption requirement has a “Phone call” scenario and 6.1 lists “a call mid-play”. Decide with the user whether to drop them or keep them as generic OS-interruption checks (Siri, another app's audio). Seen in 1.1.

## Workflow follow-up

- Archive the change with `openspec archive multitrack-web-audio-playback` after review, so `multitrack-playback` and `playback-transport` become main specs.
