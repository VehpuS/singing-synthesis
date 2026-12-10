# Proposal: End-to-end browser tests from upload to download

## Why

The app's core promise (upload a MusicXML score, hear every part sung, download the audio) has no end-to-end test. Vitest covers the MusicXML → oddvoices JSON conversion and renders components in jsdom, but nothing checks that a real browser turns a real upload into real, correct audio, plays it and downloads it. The CI `build-wasm` job only checks that the WebAssembly files exist. A broken worker, a wrong voice path on GitHub Pages, silent or mistimed audio, or a broken download would all ship green.

The three UI plans (`multitrack-web-audio-playback`, `responsive-layout-and-design-tokens`, `accessible-part-mixer-controls`) rewrite the shell, the playback path and the part controls. They need a safety net that runs against today's app first, so each later change proves it kept the pipeline working. This change pulls the browser-test harness out of `multitrack-web-audio-playback` (its tasks 1.1, 1.3, 1.4) and extends it to the real synthesis pipeline. Skills consulted: `browser-test-coverage`, `mobile-web-runtime-debugging`.

## What Changes

- A Playwright suite in `musicxml-singer-with-oddvoices/e2e/` with two lanes:
  - **Fast lane** (every pull request, every OS-agnostic UI check): fake synthesis returning a distinct tone per part, no WebAssembly or voice files. Runs the layout, playback-control and accessibility scenarios at phone portrait, phone landscape and desktop, in Chromium and WebKit.
  - **Full lane** (pull requests that touch synthesis, conversion, playback, the build or the workflows; every push to `main` before deploy; nightly): the real production build with the compiled oddvoices module and real voice files, in Chromium.
- Full-lane scenarios that run the whole pipeline through the UI:
  - **Upload → generation:** upload each fixture through the real file input; every expected part (including chord-level and voice splits) appears and finishes generating; no console errors or failed requests.
  - **Sound checks on the generated audio:** a valid WAV; duration within 5% of the score's length from its tempo and note values; audible where notes are and near-silent across rests; the sung pitch of sampled notes within 50 cents of the written pitch; parts audibly different from each other.
  - **Playback:** pressing play produces sound from every part at once (measured by an output probe, not by ear), position advances, pause/stop/seek behave, and mute/solo change what is heard.
  - **Download:** the WAV and JSON downloads have the expected file names; the WAV is byte-identical to the audio that was played; the JSON matches the expected conversion for the fixture.
  - **Edits regenerate:** editing a part's lyrics or changing its voice produces new audio that differs from the old and is reflected in the downloads.
  - **Production paths:** the same flow passes on a build with the GitHub Pages base path (`/singing-synthesis`), so voice and WebAssembly URLs resolve as deployed.
- A short multi-part fixture (`e2e/fixtures/satb-short.musicxml`: four voices, lyrics, a rest, a tempo marking) alongside the existing `test_music_sheets/` and conversion-test fixtures.
- CI: a fast-lane job in the existing test workflow, a full-lane job that reuses the WebAssembly build, voice files cached by Git LFS object id so runs do not exhaust the LFS bandwidth quota, and a nightly schedule. Traces, screenshots, and the generated WAVs of failing tests are uploaded as artifacts.
- The deploy workflow runs the full lane against the Pages build before publishing.

Out of scope: listening tests of voice quality, cross-voice timbre comparisons, Firefox (added later if users report issues), real-device testing (stays manual in each change), and the Python and NNSVS parts of the repo.

## Capabilities

### New Capabilities

- `score-audio-pipeline`: the user-visible contract from a MusicXML upload to per-part sung audio and its downloads (parts found, audio generated and correct in length, timing and pitch, downloads named and consistent, edits regenerate). It is written down now so the browser suite and every later UI change are held to it.

### Modified Capabilities

None (no main specs exist yet). Later changes add playback requirements in `multitrack-playback` and `playback-transport`; their scenarios extend this suite.

## Impact

- Code: new `e2e/` (config, helpers, scenarios, fixtures, README); `src/oddvoices/fakeOddvoicesClient.ts` and a `vite --mode e2e` alias; test-only diagnostics guarded by the e2e mode; `package.json` scripts `e2e`, `e2e:full`.
- Dev dependencies: `@playwright/test`, `@axe-core/playwright`. No runtime dependency.
- CI: `.github/workflows/test-musicxml-singer-with-oddvoices.yml` (new jobs, nightly schedule), `deploy-musicxml-singer-with-oddvoices.yml` (full lane gate).
- Other plans: `multitrack-web-audio-playback` tasks 1.1, 1.3, 1.4 move here; the other two plans depend on this harness instead of that change.
