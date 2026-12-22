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
- Sound on the first tap on iOS and Android, including with the iOS silent switch on where `navigator.audioSession` exists.
- Bounded memory for long, many-part scores.
- A test seam: engine logic testable in Vitest, and the full flow testable in Playwright without voice files.

**Non-Goals:**

- Tempo change, pitch shift, looping a range, count-in or metronome (possible later on top of the same engine).
- Offline/PWA install, persisting the mix between visits.
- Phone calls and other operating-system interruptions: playback is a preview of the generated vocals, not a rehearsal player.
- Background and lock-screen playback (Media Session, a media-stream `<audio>` sink): deferred to a later stage with the real-device silent-switch check (tasks, Follow-ups).
- Changing how or when synthesis runs.

## Decisions

### 1. Web Audio graph instead of media elements

One `AudioContext`; per part: scheduled `AudioBufferSourceNode`s → part `GainNode` → master `GainNode` → limiter (`DynamicsCompressorNode`, threshold −1 dBFS, ratio 20, no knee; added by sinsy-languages L.8, since four parts summed with no headroom can go over full scale) → output. All sources for a play start at `startAt = context.currentTime + 0.05` with the same score offset.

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

### 4. Unlock and output route

- **Unlock:** the transport's play handler calls `context.resume()` synchronously in the event handler before any `await`; the context itself is created lazily on the first play (creating it earlier on iOS leaves it `suspended`). If `resume()` rejects, state becomes `blocked` and the transport shows "Tap play to start audio".
- **Output:** the master gain connects to `context.destination` through the limiter, and `navigator.audioSession.type = "playback"` is set before the first `resume()` when the API exists (Safari 17+), so the iOS silent switch does not mute the preview.
  - *Alternative: master gain → `MediaStreamAudioDestinationNode` → one hidden `<audio>` element, with Media Session metadata and handlers.* Needed for playback with the screen locked and for lock-screen controls on iOS, and it would also cover the silent switch on iOS versions without `audioSession`, but it behaves differently across iOS versions and needs a real-device spike first. Deferred with that spike and the real-device silent-switch check (tasks, Follow-ups); the engine keeps the master gain as the single output node so the sink can be added later without changing the graph.
- **Not handled:** phone calls and other interruptions (out of scope). If the operating system suspends the context, the transport does not try to recover beyond what the next play does.

### 5. Transport bar replaces `MediaControls`; per-part players go away

`src/components/TransportBar/` holds play/pause toggle, stop, back/forward 5 s, a MUI `Slider` (with `aria-valuetext` "1:30 of 3:05"), and elapsed/total. Plain `IconButton`s replace the `ToggleButtonGroup`. In this change it sits where `MediaControls` sits today (in the sticky toolbar); `responsive-layout-and-design-tokens` decides its final placement per layout. Keyboard shortcuts are a document `keydown` listener that ignores events from inputs, textareas, sliders, buttons and contenteditable.

`PartAudio` becomes `PartCurrentLyric`: it finds the active lyric from the engine position with a binary search over `lyricsEvents` (pure function, unit-tested). Each part card gets a minimal Mute / Solo pair (`aria-pressed`) so the mix is usable before the redesign.

### 6. Browser tests build on `e2e-browser-tests`

The Playwright suite, fake synthesis mode, output probe and page object come from `e2e-browser-tests`, which lands first and covers today's media-element playback. This change updates the page object for the transport bar and adds scenarios. The engine exposes read-only diagnostics on `window.__playbackDiagnostics` in every build, because the full lane tests the production build (state, position, effective gains, context state, the SHA-256 of each part's loaded WAV); they expose only what the page already holds and change nothing; the output probe's Web Audio path then checks what is actually heard. The existing full-lane scenarios (generation, real playback, downloads) must keep passing unchanged except for page-object locators.

## Risks / Trade-offs

- [Chunk scheduling starves if a hidden page's timers stop entirely] → 40 s lookahead; Playwright scenario throttles timers. Playback with the screen locked is deferred (tasks, Follow-ups).
- [Context rejects the WAV sample rate] → full-buffer fallback path, covered by a unit test with a fake context that rejects the rate.
- [Removing the per-part native players removes per-part independent listening] → solo covers that use; downloads remain for offline listening.

- [Without `navigator.audioSession` (iOS before 17) the silent switch mutes the preview] → accepted for now; the deferred media-stream sink would cover it.

## Migration Plan

Ship as one release: the transport bar and engine replace the old controls in the same deploy. Rollback is a revert of the change; no stored data is involved.

## Open Questions

- Exact chunk and lookahead sizes may be tuned after the real-device memory check (task 6.2); the spec's memory requirement, not the numbers, is the contract.
