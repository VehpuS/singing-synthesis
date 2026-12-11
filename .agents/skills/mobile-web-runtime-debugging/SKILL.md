---
name: mobile-web-runtime-debugging
description: >
  Debug browser-only failures in the MusicXML Singer web app with a disciplined
  live-browser workflow. Use when tasks mention playback failing or drifting on
  a phone, iOS Safari or Android Chrome quirks, multitrack playback, the Web
  Audio engine, AudioContext state, the silent switch, background or lock-screen
  playback, the oddvoices web worker or WebAssembly, browser console errors, or
  Playwright / DevTools inspection.
---

# Mobile Web Runtime Debugging

Adapted from the choir-lms skill of the same name for
`musicxml-singer-with-oddvoices`, a Vite + React app with no backend.

## Keep the repro as a test

Once a browser-only failure is understood, capture it as a Playwright scenario
under `musicxml-singer-with-oddvoices/e2e/` with the `browser-test-coverage`
skill (fake synthesis, generated audio, emulated devices), instead of leaving it
as a manual script. Behavior that only a real device shows (iOS silent switch,
lock screen, interruptions by a call) goes in the change's manual test list.

## Goals

- Reproduce the failure on a fresh page.
- Correlate UI state, console output, `AudioContext` state and network traffic for the same user action.
- Route quickly to the owning runtime code instead of mapping the whole app.
- Separate validated code fixes from residual browser noise.

## Startup

1. Run the app: `npm run dev` in `musicxml-singer-with-oddvoices` (needs the
   compiled oddvoices module), or `npm run dev:skip-oddvoices` with the fake
   synthesis mode when the repro does not need real voices.
2. Reload before each serious repro so preserved console events do not masquerade as current failures.
3. Record the exact repro path, for example
   `Upload test_music_sheets/chord-example.xml -> wait for all parts -> Play -> Solo part 2 -> rotate`.
4. For phone behavior, use Playwright device emulation (`devices['iPhone 15']`,
   `devices['Pixel 7']`, and their `landscape` variants) first, then a real
   device through Safari Web Inspector or `chrome://inspect` when emulation
   cannot show it.

## Smart Routing

Start from the nearest owning surface:

- Playback engine and transport: `src/playback/` (once added by the
  `multitrack-web-audio-playback` change); before that, `src/components/MediaControls/` and `src/components/Part/PartAudio.tsx`
- Synthesis: `src/oddvoices/oddvoicesClient.ts`, `src/oddvoices/oddvoices.worker.ts`, `src/components/App/useGenerateAudio.tsx`
- Score rendering: `src/components/OpenSheetMusicDisplay/`

Before editing, answer:

- Is the failure in synthesis (no WAV bytes), in decoding (bytes but no buffer), or in playback (buffer but no sound / wrong timing)?
- What is `audioContext.state` before and after the tap (`suspended`, `running`, `interrupted`, `closed`)?
- Was the failing call made inside a user gesture's task?
- Is the signal tied to the current tap, or preserved noise from a prior page state?

## Browser Debug Loop

For each attempt, capture these together:

1. UI transition: did the transport state, position, or an error change?
2. Console delta: only the messages that appear after the triggering action.
3. Audio state: `AudioContext.state`, `currentTime`, `baseLatency`/`outputLatency`, and the engine's own position.
4. Network delta (voice files, `.wasm`, `.data`): URL, status, size, timing.

## Playback-Specific Heuristics

- No sound on iPhone while the page shows `Playing`: the ring/silent switch mutes Web Audio unless the audio session is `playback`; check `navigator.audioSession?.type`.
- Sound starts only on the second tap: the `AudioContext` was created or resumed outside a gesture; it must be resumed synchronously in the tap handler.
- Parts drift apart: each part is started at a different time; every source must start at the same `context.currentTime + lead` and seek must restart all sources at one offset.
- Playback stops when the screen locks or the tab is hidden: iOS suspends a page whose audio is not routed through a media element; check the engine's background strategy and `visibilitychange` handling.
- Playback silent after a phone call or Siri: the context went `interrupted`; the transport must show paused and resume on the next tap.
- Memory pressure / tab reload on older iPhones with many long parts: measure decoded buffer sizes (`length × channels × 4` bytes).
- `NotAllowedError` from `play()` or `resume()`: not in a gesture, or the gesture was consumed by an `await` before the call.

## Validation Order

After the first substantive edit:

1. Run the narrowest unit test for the touched slice (`npx vitest run <file>`).
2. Run `npx tsc --noEmit`.
3. Run the matching Playwright scenario, then repeat one fresh manual repro on a reloaded page.

## Reporting

When you close out a debugging pass, report three things separately:

- what was reproduced live (and on which device or emulation)
- what was fixed and code-validated
- what browser noise remains unproven or unrelated, and what still needs a real-device check
