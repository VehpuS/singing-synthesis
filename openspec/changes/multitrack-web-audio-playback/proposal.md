# Proposal: Multitrack playback that works on phones

## Why

The app generates one sung voice per part from a MusicXML score; its playback is a preview of those vocals, all parts together or with some muted or soloed. Today each part is a separate `<audio controls>` element, and the shared Play/Pause/Stop/Jump buttons (`src/components/MediaControls/index.tsx`) loop over `document.querySelectorAll("audio")` and call `play()` / set `currentTime` on each one. On phones this does not work reliably:

- **Parts start out of step.** Each `play()` starts its element whenever that element is ready, so parts begin tens to hundreds of milliseconds apart and drift further on seek. There is no shared clock and no single position.
- **No mix on iOS.** `HTMLMediaElement.volume` is read-only on iOS, so a per-part balance, mute or solo cannot be built on media elements there.
- **Playback is fragile on iOS Safari.** Several media elements compete for one audio session; a `play()` that is not directly inside the tap is refused (`NotAllowedError`, currently an unhandled promise rejection); the ring/silent switch silences the page; and after a call, Siri or locking the screen the elements end up in different states.
- **The controls are misleading.** The transport is an `exclusive` `ToggleButtonGroup`, so the last action stays "selected"; its accessible names are left over from an MUI sample (`italic`, `underlined`, `color`); and `Jump to` asks for a number of seconds in a text field. Each part also shows its own native player, so there are N+1 sets of play buttons.
- The lyrics captions in `PartAudio.tsx` are added in a ref callback, so every re-render adds another caption track.

Findings come from reading the code with the `mobile-web-runtime-debugging`, `apple-hig-ios` (audio session, interruptions, 44 pt transport targets), `music-ui-iconography` (one play/pause control that swaps state) and `laws-of-ux` (Jakob's law: one familiar transport, not N+1) skills.

## What Changes

- Add one Web Audio playback engine that owns every part: a single `AudioContext`, one buffer per part built from the synthesized WAV bytes, a gain per part and a master gain, all parts started on the same context time, and one position for the whole score.
- Replace the per-part `<audio controls>` elements and `MediaControls` with one **transport bar**: a play/pause toggle, stop (return to start), a seek slider with elapsed and total time, and skip back / forward by a few seconds. **BREAKING** (UI): the per-part native players and the `Jump to` seconds field are removed.
- Unlock audio on phones: resume the context inside the tap and play directly to the output, requesting the `playback` audio session where the browser supports it (so the iOS silent switch does not mute the preview).
- Expose per-part **volume, mute and solo** in the engine (the controls themselves are designed in `accessible-part-mixer-controls`; this change ships a minimal mute/solo toggle per part so the mix is usable immediately).
- Keep the lyrics in sync with playback by showing the current lyric per part from the engine's position, instead of a caption track on a media element.
- Extend the browser suite from `e2e-browser-tests` (which lands first) with playback-sync, mix and transport scenarios, and expose read-only engine diagnostics in its test mode.

Out of scope: phone calls and other operating-system interruptions (the app is a vocal generator, not a rehearsal player); background and lock-screen playback (Media Session, a media-stream audio element) and the real-device check of the silent switch, both deferred to a later stage (see tasks, Follow-ups); changing synthesis, the MusicXML conversion, the downloads (each part stays downloadable as WAV and JSON), tempo or pitch shaping, looping a section, recording, and offline (PWA) support. Visual restyling beyond the transport bar belongs to `responsive-layout-and-design-tokens` and `accessible-part-mixer-controls`.

## Capabilities

### New Capabilities

- `multitrack-playback`: playing every synthesized part of a score together in sync, with one position, seeking, per-part gain / mute / solo, and the mobile audio-session behavior (gesture unlock and silent switch).
- `playback-transport`: the single set of controls a user plays, pauses, stops and seeks the whole score with, including its accessible names, keyboard operation and time display.

### Modified Capabilities

None (no specs exist yet).

## Impact

- Code: new `musicxml-singer-with-oddvoices/src/playback/` (engine, WAV-to-buffer, React hook / context); `src/components/MediaControls/` replaced by a transport bar component; `src/components/Part/PartAudio.tsx` removed or reduced to a lyric display; `src/components/App/index.tsx` wires the engine to `audioOutputs`.
- Tests: new unit tests for the engine against a fake `AudioContext`; new scenarios in the `e2e/` suite from `e2e-browser-tests`, and its page object updated for the transport bar; `MediaControls.test.tsx` and `PartAudio.test.tsx` rewritten.
- Dependencies: none added (Playwright comes with `e2e-browser-tests`).
- Deploy: unchanged (still a static build); the fake synthesis mode is excluded from the production build.
