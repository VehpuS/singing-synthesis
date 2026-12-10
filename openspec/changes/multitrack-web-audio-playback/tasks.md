# Tasks

All commands run in `musicxml-singer-with-oddvoices`. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint.

## 1. Test harness and real-device spike

- [ ] 1.1 Add the fake synthesis client (`src/oddvoices/fakeOddvoicesClient.ts`, shared `SynthesisClient` type) and `vite --mode e2e` alias; verify `npx tsc --noEmit` passes and `npm run build` output contains no fake client code (grep the bundle)
- [ ] 1.2 Real-device spike (throwaway page under `e2e/spikes/`, not shipped): 4 tones via Web Audio, routed (a) to `destination` with `navigator.audioSession.type = "playback"`, (b) through `MediaStreamAudioDestinationNode` → `<audio>` with Media Session. On an iPhone (silent switch on, screen lock for 2 min, a call) and an Android phone, record sound/no sound, output route, latency and lock-screen controls in `design.md` Decision 4; confirm or switch to the fallback with the user
- [ ] 1.3 Add Playwright (`@playwright/test`, `@axe-core/playwright` as dev deps), `e2e/playwright.config.ts` with `phone-portrait`, `phone-landscape`, `desktop` projects serving `vite --mode e2e`, an `npm run e2e` script, and `e2e/README.md`; first scenario `upload-generates-parts.spec.ts` uploads `test_music_sheets/chord-example.xml` and sees every part ready; verify it passes on all three projects
- [ ] 1.4 Run the e2e suite in the existing PR test workflow (`.github/workflows/`); verify the job passes on the PR

## 2. Engine core

- [ ] 2.1 WAV reader (`src/playback/wav.ts`): parse RIFF header, expose rate, channels, frame count and an Int16 view without copying; chunk-to-Float32 conversion; unit tests with generated WAVs including odd chunk ordering and a truncated file (rejects with a clear error)
- [ ] 2.2 Mix rules (`src/playback/mix.ts`): effective gain per part from volume / mute / solo; unit tests for the spec's solo and mute scenarios
- [ ] 2.3 Engine (`src/playback/engine.ts`) with injected context factory: load/unload, play/pause/stop/seek, shared start time, chunk scheduler with 20 s chunks and 40 s lookahead, end-of-score stop, full-buffer fallback when the sample rate is rejected; unit tests against a fake context with a manual clock (all parts' first `start()` share one time; seek restarts all at one offset; end resets to 0)
- [ ] 2.4 Part replacement while playing (voice/lyrics change, new upload); unit tests for the spec's "Voice changed during playback" and "New score uploaded" scenarios
- [ ] 2.5 Gain ramps with `setTargetAtTime`; unit test that mute/solo/volume change gain without stopping sources

## 3. Mobile audio behavior

- [ ] 3.1 Lazy context creation and synchronous `resume()` in the play handler; `blocked` state with "Tap play to start audio"; unit test with a fake context whose `resume()` rejects (no unhandled rejection)
- [ ] 3.2 Audio session and output route per the outcome of 1.2 (`audioSession.type`, media-stream `<audio>` sink); unit test that the sink is set up once and torn down on unload
- [ ] 3.3 Interruption handling via `statechange` (`interrupted`/`suspended` → paused at position); unit test with a fake context that changes state mid-play
- [ ] 3.4 Media Session metadata (score title from the MusicXML work title, else file name), `setPositionState`, and action handlers; unit test with a stubbed `navigator.mediaSession`

## 4. React integration and transport bar

- [ ] 4.1 `PlaybackProvider` / `usePlayback()` wired to `audioOutputs` in `App`; position via `requestAnimationFrame` only while playing; component test that loading/unloading follows `audioOutputs`
- [ ] 4.2 `TransportBar` component (play/pause toggle, stop, back/forward 5 s, position slider with `aria-valuetext`, elapsed/total) replacing `MediaControls` in the toolbar; rewrite `MediaControls.test.tsx` as `TransportBar.test.tsx` covering names, toggle state, disabled-before-ready
- [ ] 4.3 Keyboard shortcuts (Space, Left, Right) that ignore inputs, textareas, sliders, buttons; component test for the "Typing lyrics" scenario
- [ ] 4.4 Remove the per-part `<audio controls>`; add `PartCurrentLyric` (binary search over `lyricsEvents`, unit-tested) and a minimal Mute / Solo pair per part with `aria-pressed`; update `PartAudio.test.tsx` / `Part.test.tsx`
- [ ] 4.5 Browser scenarios: `playback-sync.spec.ts` (all parts scheduled at one start time after play and after seek, via diagnostics), `playback-mix.spec.ts` (solo/mute effective gains), `transport-keyboard.spec.ts`, `transport-touch-targets.spec.ts` (≥ 44 × 44 px on all projects); verify all pass on the three projects

## 5. Docs

- [ ] 5.1 Update `musicxml-singer-with-oddvoices/README.md` ("How playback works": engine, chunking, mobile audio session, test mode) and verify the documented `npm run e2e` command runs as written

## 6. Manual device checks

- [ ] 6.1 iPhone (Safari, and added to the Home Screen) and Android (Chrome), real synthesis, a 4-part score: first tap plays; silent switch on; solo/mute/volume; seek while playing; lock screen 2 minutes then lock-screen pause/play; headset button; a call mid-play; rotate during playback
- [ ] 6.2 Memory: an 8-part, ~5-minute score on the oldest available iPhone, played to the end without a reload; record the measured memory in `design.md` and tune chunk sizes if needed

## Follow-ups

<!-- Park unrelated findings here (one line each: what, where seen, repro). -->

## Workflow follow-up

- Archive the change with `openspec archive multitrack-web-audio-playback` after review, so `multitrack-playback` and `playback-transport` become main specs.
