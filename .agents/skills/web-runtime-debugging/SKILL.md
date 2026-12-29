---
name: web-runtime-debugging
description: Debug failures that only show in a browser or on a phone's browser, with a disciplined live-browser loop - fresh page, one recorded repro path, and the UI, console, network and runtime state captured for the same action. Use when web playback, media, audio, workers, WebAssembly, blob URLs, permissions or authentication fail in the browser, when a bug shows only on iOS Safari or Android Chrome, when inspecting a live page with Playwright or DevTools, or when old console noise may be hiding the real failure.
metadata:
  version: "1.0.0"
  source: https://github.com/VehpuS/skills
---

# Web runtime debugging

For bugs that reproduce only in a running browser, or that only a live page makes diagnosable. Unit tests and type checks still come first where they can show the failure.

## What the project tells you

Read these from the project's `CLAUDE.md` or `AGENTS.md` (a `Web runtime debugging` section, or the browser suite's README). If one is missing, find it in the repo, use it, and suggest adding it there:

- the command that serves the app, and any mode that avoids sign-in or slow dependencies (mock data, fake services)
- where each runtime concern lives (for example playback, audio engine, workers, auth), so you start from the owning code
- the console warnings that are always there and mean nothing
- the narrowest test and type-check commands for a runtime file
- which repro paths need a signed-in user

## Keep the repro as a test

Once the failure is understood, capture it as a browser test with the `browser-tests` skill (mock data, fake services, generated media, emulated devices) instead of leaving a manual script. Behavior only a real device shows (an iPhone's silent switch, the lock screen, an incoming call) goes in the change's manual test list.

## Start clean

1. Start the app with the project's command. After the dev server restarts, discard old page handles and open a new page.
2. Reload before every serious attempt, so preserved console events do not pass for current ones.
3. Write down the exact repro path before debugging, for example `Upload song.xml -> wait for all parts -> Play -> rotate`.
4. For phone behavior, use Playwright's device emulation first (an iPhone and a Pixel, portrait and landscape), then a real device through Safari Web Inspector or `chrome://inspect` when emulation cannot show it.

## Signed-in repros

Before a repro that needs a signed-in user (cloud files, account data, token-backed requests), stop and tell the user that sign-in is needed, ask them to sign in to the app, and wait until they confirm. Do not type their credentials. Prefer a mode with mock data when the failure does not depend on the real service.

## Route to the owning code

Start from the nearest owning surface the project names, not from a map of the whole stack. Before editing, answer:

- Which entry point does this repro actually call? Verify it in the running page; a library may enter through a different method than you expect.
- Which stage fails: getting the data (network, storage), turning it into something usable (decoding, parsing, a worker), or using it (playing, rendering, timing)?
- What state was the runtime in before and after the action (for audio, `AudioContext.state`)?
- Did the failing call run inside the user gesture's task, or after an `await` used the gesture up?
- Is the signal from this action, or noise left from an earlier page state?

## Debug loop

For each attempt, capture together, for the same action:

1. **UI:** what changed on screen (state, position, an error).
2. **Console delta:** only messages that appear after the action.
3. **Network delta:** URL, method, status, initiator, size and timing.
4. **Runtime state:** whatever the failure is about, for example `AudioContext` state and `currentTime`, a media element's `paused`, `currentTime` and `src`, or a worker's messages.

Treat the project's known warnings as background unless they line up with the failure.

### Instrumenting the page

- Wrap the calls in question (`HTMLMediaElement.prototype.play` / `pause` / `load`, `URL.createObjectURL` / `revokeObjectURL`, `Storage.prototype.setItem`, `console.error`), stamp each entry with `performance.now()` relative to the action, and read the timeline back. Record `new Error().stack` inside a wrapper to find the caller. Patch prototypes: media elements created in code are not in the DOM, so `document.querySelector('audio')` finds nothing.
- Silence media with `volume = 0`, never `muted = true`: Chrome pauses a muted element it treats as background media ("video-only background media was paused to save power"), which looks like a player that starts, then reports paused while its position moves.
- A Resource Timing entry appears only when a download finishes, so a slow download in progress looks like no request at all. Check the app's own loading state and `navigator.connection` before concluding nothing was requested.
- A few `net::ERR_FILE_NOT_FOUND` errors for blob URLs around a source change are the old element's last range requests. A stream of them while media plays is a bug.
- Scripted drags on sliders and drag handles need a stepped sequence (`pointerdown`, several `pointermove`, `pointerup` on `document`); a two-point drag moves one step.

## Phone browser signatures

- **Page says playing, no sound on an iPhone:** the silent switch mutes Web Audio unless the audio session is `playback`; check `navigator.audioSession?.type`.
- **Sound starts on the second tap only:** the `AudioContext` was created or resumed outside a gesture; resume it synchronously in the tap handler.
- **`NotAllowedError` from `play()` or `resume()`:** not in a gesture, or an `await` before the call used the gesture up.
- **Tracks drift apart:** sources started at different times; start all at one `context.currentTime + lead`, and seek by restarting all at one offset.
- **Stops when the screen locks or the tab hides:** iOS suspends Web Audio that is not routed through a media element; check the background strategy and `visibilitychange` handling.
- **Silent after a call or Siri:** the context went `interrupted`; the UI should show paused and resume on the next tap.
- **Tab reloads on older iPhones:** memory pressure; measure decoded buffers (`length × channels × 4` bytes).
- **Media from a cloud API fails with 403 or is blocked by the browser:** the page is loading the raw URL without the auth header; fetch it with the token, then play a blob URL.

## Validate

After the first real edit:

1. Run the narrowest test for the touched file.
2. Run the smallest type check that covers it.
3. Run the matching browser test, then one fresh repro on a reloaded page.

## Report

Report three things separately:

- what was reproduced live, and on which device or emulation
- what was fixed and validated in code
- what browser noise remains unproven or unrelated, and what still needs a real-device check

If the page still shows noise after a validated fix, say so instead of folding it into the original failure.
