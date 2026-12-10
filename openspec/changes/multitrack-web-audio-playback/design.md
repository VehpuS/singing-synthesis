# Design: Multitrack playback that works on phones

## Context

See proposal.md (Why) for the failures. Current shape of the code that matters here:

- `useGenerateAudio` (`src/components/App/useGenerateAudio.tsx`) holds `audioOutputs: Uint8Array[]`, one WAV file per part, produced by the oddvoices worker. A part's entry is replaced when its lyrics or voice change; `resetAudioOutputs()` clears all on a new upload.
- `PartAudio` turns each WAV into an object URL for an `<audio controls>` element and adds lyric captions; `PartDownloads` makes its own object URL for the download chip. Downloads stay as they are.
- `MediaControls` drives all `<audio>` elements found in the document.
- The WAV format is whatever oddvoices writes (16-bit PCM, mono, a fixed sample rate). The engine reads the RIFF header rather than assuming the rate.
- There is no browser test suite; Vitest + Testing Library run in jsdom, which has no Web Audio.

## Goals / Non-Goals

**Goals:**

- One clock for all parts; sample-accurate start, seek and end.
- A gain stage per part that works on iOS.
- Sound on the first tap on iOS and Android; survive silent switch, interruptions, screen lock.
- Bounded memory for long, many-part scores.
- A test seam: engine logic testable in Vitest, and the full flow testable in Playwright without voice files.

**Non-Goals:**

- Tempo change, pitch shift, looping a range, count-in or metronome (possible later on top of the same engine).
- Offline/PWA install, persisting the mix between visits.
- Changing how or when synthesis runs.

## Decisions

### 1. Web Audio graph instead of media elements

One `AudioContext`; per part: scheduled `AudioBufferSourceNode`s → part `GainNode` → master `GainNode` → output. All sources for a play start at `startAt = context.currentTime + 0.05` with the same score offset.

- *Alternative: keep N `<audio>` elements and resync them on a timer.* Lost: no volume on iOS, start skew is inherent, and iOS handles several concurrent media elements poorly.
- *Alternative: mix all parts to one buffer offline, play one element.* Lost: every mute/solo/volume change would need a re-render (seconds for a long score) and would restart playback.
- *Alternative: a library (Tone.js, Howler).* Lost: adds a runtime dependency for a graph of a few nodes; Howler uses media elements on iOS for long files, which reintroduces the problem.

### 2. Chunked sources built from the WAV bytes, at the WAV's sample rate

The engine parses the WAV header and keeps a view on the PCM bytes that `useGenerateAudio` already holds (no copy). It creates `AudioBuffer`s of **20 s** per part on demand, converting Int16 → Float32, and schedules each chunk back to back on the context clock, keeping **40 s** scheduled ahead. The `AudioContext` is created with `sampleRate` equal to the WAV's rate, so chunk boundaries fall on exact sample frames and need no resampling (no clicks). If the browser rejects that rate, the engine falls back to full-length buffers for every part (correct, more memory).

- Memory: about 3 chunks × 20 s × rate × 4 bytes per part (≈ 10 MB per part at 44.1 kHz) on top of the WAV bytes the app already keeps, instead of the full decoded length (≈ 53 MB per part for 5 minutes).
- *Alternative: `decodeAudioData` the whole file per part.* Lost: 8 parts × 5 min is about 420 MB of Float32 on top of the WAV bytes, past what older iPhones keep a tab alive with; also an extra copy of each file.
- *Alternative: an `AudioWorklet` that reads the PCM directly.* Lost for now: needs a shared buffer per part and a worklet module in the Vite build; chunks are simpler and enough. Kept as the path if chunk scheduling proves unreliable on throttled background timers.
- The 40 s lookahead tolerates timers throttled to once a second or slower while the page is hidden.

### 3. Engine as a framework-free module behind a React context

`src/playback/engine.ts` exposes `load(partId, wavBytes)`, `unload(partId)`, `play()`, `pause()`, `stop()`, `seek(seconds)`, `setPartGain(partId, 0..1)`, `setPartMuted`, `setPartSoloed`, `getPosition()`, `duration`, and a `subscribe` for state changes (`stopped | playing | paused | blocked`). A `PlaybackProvider` + `usePlayback()` hook adapts it to React; position for display is read on `requestAnimationFrame` only while playing, so React does not re-render every frame for the whole tree. Gain changes use `setTargetAtTime` (≈ 15 ms) so they do not click. Solo/mute resolve to an effective gain per part in a pure function, unit-tested.

The engine takes an injected `createContext()` so Vitest uses a fake context with a controllable clock; jsdom has no Web Audio.

### 4. Unlock, silent switch, interruptions, background

- **Unlock:** the transport's play handler calls `context.resume()` synchronously in the event handler before any `await`; the context itself is created lazily on the first play (creating it earlier on iOS leaves it `suspended`). If `resume()` rejects, state becomes `blocked` and the transport shows "Tap play to start audio".
- **Silent switch:** set `navigator.audioSession.type = "playback"` when the API exists (Safari 17+).
- **Background and lock screen:** route the master gain into a `MediaStreamAudioDestinationNode` played by one hidden `<audio>` element, and set `navigator.mediaSession` metadata, `setPositionState` and `play` / `pause` / `stop` / `seekto` / `seekbackward` / `seekforward` handlers. On iOS a page keeps running with the screen locked only while a media element plays, and the lock-screen controls attach to media elements. This also covers the silent switch on iOS versions without `audioSession`.
  - This path is verified first on a real iPhone (task 1.2). If it fails there (no sound, sound from the earpiece, or added latency over 150 ms), the fallback is direct output to `context.destination` with `audioSession` only, and lock-screen playback is recorded as unsupported on that platform in the spec.
- **Interruptions:** listen to `context.onstatechange`; `interrupted` or an unexpected `suspended` while playing records the current position and moves the engine to `paused`. `visibilitychange` does not pause.

### 5. Transport bar replaces `MediaControls`; per-part players go away

`src/components/TransportBar/` holds play/pause toggle, stop, back/forward 5 s, a MUI `Slider` (with `aria-valuetext` "1:30 of 3:05"), and elapsed/total. Plain `IconButton`s replace the `ToggleButtonGroup`. In this change it sits where `MediaControls` sits today (in the sticky toolbar); `responsive-layout-and-design-tokens` decides its final placement per layout. Keyboard shortcuts are a document `keydown` listener that ignores events from inputs, textareas, sliders, buttons and contenteditable.

`PartAudio` becomes `PartCurrentLyric`: it finds the active lyric from the engine position with a binary search over `lyricsEvents` (pure function, unit-tested). Each part card gets a minimal Mute / Solo pair (`aria-pressed`) so the mix is usable before the redesign.

### 6. Fake synthesis for browser tests

`vite --mode e2e` aliases `src/oddvoices/oddvoicesClient.ts` to `src/oddvoices/fakeOddvoicesClient.ts`, which returns, per part, a WAV of a distinct sine tone whose length follows the part's events; voice loading resolves immediately. The engine exposes read-only diagnostics on `window.__playbackDiagnostics` only in that mode (per-part scheduled start times, effective gains, context state). Playwright (`e2e/playwright.config.ts`) runs projects `phone-portrait`, `phone-landscape`, `desktop`, plus WebKit `iphone` when WebKit is installed. Production builds never include the fake client (asserted by a build check).

## Risks / Trade-offs

- [`MediaStreamAudioDestinationNode` → `<audio>` behaves differently across iOS versions] → real-device spike before building on it (task 1.2), with a defined fallback.
- [Chunk scheduling starves if a hidden page's timers stop entirely] → 40 s lookahead; Playwright scenario throttles timers; manual lock-screen check over 2 minutes.
- [Context rejects the WAV sample rate] → full-buffer fallback path, covered by a unit test with a fake context that rejects the rate.
- [Removing the per-part native players removes per-part independent listening] → solo covers that use; downloads remain for offline listening.
- [Fake synthesis drifts from the real client's contract] → both implement one `SynthesisClient` interface; type-checked.

## Migration Plan

Ship as one release: the transport bar and engine replace the old controls in the same deploy. Rollback is a revert of the change; no stored data is involved.

## Open Questions

- Exact chunk and lookahead sizes may be tuned after the real-device memory check (task 6.2); the spec's memory requirement, not the numbers, is the contract.
