# Design: End-to-end browser tests from upload to download

## Context

See proposal.md (Why). Facts that shape the approach:

- Synthesis needs the compiled oddvoices module (`npm run build-oddvoices`, Emscripten) and its pronunciation dictionary (Git LFS in the submodule), plus voice files: `air` 74 MB, `cicada` 59 MB, `quake` 94 MB, all Git LFS. The CI `build-wasm` job already builds the module; the deploy workflow already fetches the voices.
- GitHub's free Git LFS bandwidth is 1 GB per month, so fetching all voices on every run (≈ 227 MB) would exhaust it in a few runs.
- The oddvoices JSON a part is synthesized from (downloadable per part) lists `noteOn` / `noteOff` times in seconds and `setTargetFrequency` values in Hz, and its conversion is already pinned by the Vitest fixtures in `src/oddVoiceJSON/tests/`. It is the reference for expected timing and pitch, so the browser suite does not re-parse MusicXML.
- Today each part plays through its own `<audio>` element; after `multitrack-web-audio-playback` it plays through a Web Audio engine. The suite must work against both.

## Goals / Non-Goals

**Goals:**

- Prove the pipeline (upload → parts → real audio → playback → download) through the UI, as a user does it.
- Check the audio objectively (length, silence, pitch, simultaneity), so a test fails on silent, truncated or wrong audio.
- Keep the pull request loop fast; run the heavy lane only where it can catch something.
- Write scenarios against today's app first, so the later UI changes are measured against them.

**Non-Goals:**

- Judging voice quality or comparing against golden audio files byte for byte (synthesis output may change legitimately with an oddvoices update).
- Replacing the Vitest conversion tests; the suite trusts them for the JSON and checks the audio against that JSON.

## Decisions

### 1. Two lanes from one suite

One Playwright config with projects tagged by lane. Scenarios tagged `@full` need real synthesis; the rest run in both lanes.

| Lane | Server | Synthesis | Browsers / viewports | When |
| ---- | ------ | --------- | -------------------- | ---- |
| Fast | `vite --mode e2e` | fake client: one sine tone per part at that part's first target frequency, length from its JSON | Chromium and WebKit × `phone-portrait`, `phone-landscape`, `desktop` | every PR touching the app |
| Full | `vite preview` of the production build, plus a second build with `--base /singing-synthesis` | real worker, WebAssembly and `air` voice (all three voices nightly) | Chromium, `desktop` and `phone-portrait` | PRs touching `src/oddvoices/**`, `src/oddVoiceJSON/**`, `src/musicXmlParsing/**`, playback, `vite.config.ts`, `package*.json` or the workflows; every push to `main` before deploy; nightly |

- *Alternative: full lane on every PR.* Lost: the WebAssembly build plus voice download adds several minutes and LFS bandwidth to UI-only PRs that cannot break synthesis.
- *Alternative: only the fake lane.* Lost: it cannot see the failures this change exists for (worker, wasm, voice URLs, real audio).

### 2. Judge the audio by analysis, against the part's JSON

`e2e/helpers/audio-analysis.ts` (Node side) parses a WAV and computes RMS in 20 ms windows and a YIN pitch estimate. For each part it reads the expected note windows and frequencies from that part's downloaded JSON and asserts:

- length within 5% of the last `noteOff` time;
- in the middle 60% of each sung note window: RMS above −40 dBFS, and for notes of at least 300 ms, pitch within 50 cents of the target frequency;
- in the middle of each gap between notes of at least 1 s: RMS at least 30 dB below the part's median note RMS;
- two parts with different notes do not produce identical audio.

The thresholds are set in one place and tuned once against current output in task 3.2; a threshold change later needs a reason in the PR.

- *Alternative: compare against stored golden WAVs.* Lost: brittle across oddvoices and Emscripten updates and large to store; analysis catches the failures that matter (silence, truncation, wrong pitch, wrong timing).

### 3. Hear playback with an output probe

`e2e/helpers/output-probe.ts` is installed with `page.addInitScript` before the app loads. It captures what the page would send to the speakers and exposes, per 50 ms, RMS and the energy at a set of target frequencies (Goertzel), read back with `page.evaluate`:

- for media elements (today): it wraps `HTMLMediaElement.prototype.play` to route each playing element through `captureStream()` into one probe `AudioContext` with an `AnalyserNode`;
- for Web Audio (after `multitrack-web-audio-playback`): it wraps `AudioNode.prototype.connect` so a connection to an `AudioDestinationNode` is also tapped into an analyser on the same context.

In the fast lane each part is a distinct tone, so "all parts sound at once" is checked by the energy at every part's frequency in the same window, and solo/mute by the energy disappearing. In the full lane the probe checks that sound is output, starts within 300 ms of pressing play, and stops on pause. Playwright clicks are trusted user gestures, so autoplay rules apply as for a user; no autoplay flags are set.

- *Alternative: read engine internals only (scheduled start times, gain values).* Kept as a complement (`window.__playbackDiagnostics` in e2e mode, from the multitrack change), but it trusts the engine; the probe checks what is actually output.

### 4. Downloads checked through Playwright's download event

Scenarios click the UI's download controls (locators by accessible name, so they keep working when the chips become menu items), wait for `page.waitForEvent("download")`, assert the suggested file name, save the file and analyse it. "Byte-identical to what was played" is checked by fetching the playing source's bytes in the page (the object URL today; the engine's loaded part bytes via diagnostics later) and comparing SHA-256 hashes.

### 5. Locators by role and name, with a page-object layer

Scenarios call a small page object (`e2e/pages/app.ts`: `upload(file)`, `parts()`, `part(name).waitReady()`, `play()`, `solo(name)`, `downloadAudio(name)`, `editLyrics(name, text)`, `setVoice(name, voice)`). It locates by role and accessible name. When the UI plans rename or move a control, only the page object changes, and that diff shows exactly which user-facing names changed.

### 6. Fixtures

- Existing: the five files in `test_music_sheets/` and the ten conversion fixtures in `src/oddVoiceJSON/tests/` (single part, chords, rests, grace notes, long lyrics).
- New: `e2e/fixtures/satb-short.musicxml`, four voices, 8 bars at ♩ = 120, lyrics, a whole-bar rest in the alto, distinct sustained notes per part; plus `e2e/fixtures/not-musicxml.xml` for the error path.
- The full lane runs every fixture through generation and audio checks (the "every fixture completes" requirement); playback and download scenarios use `satb-short`.

### 7. CI and Git LFS bandwidth

- Fast lane: new job `e2e-fast` in the test workflow (`npx playwright install --with-deps chromium webkit`, cached by Playwright version).
- Full lane: job `e2e-full` that needs `build-wasm` (which uploads `src/oddvoices/js/` as an artifact instead of rebuilding). Voices come from `actions/cache` keyed by the LFS object ids (`git lfs ls-files -l`); only on a cache miss does it run `git lfs pull --include "musicxml-singer-with-oddvoices/public/voices/air.voice"` (all voices on the nightly run). The path filter for PRs uses `dorny/paths-filter`.
- Nightly: `schedule` at a fixed off-peak time, full lane with all voices and all fixtures.
- Deploy: the deploy workflow runs `npm run e2e:full -- --grep @deploy` against its own Pages build before uploading the artifact.
- Failing tests upload the Playwright report, traces (`--trace retain-on-failure` in CI only) and the generated WAVs.

### 8. Local use

`npm run e2e` runs the fast lane. `npm run e2e:full` first checks for the compiled module and real (non-pointer) voice files and stops with a message naming what is missing (`npm run build-oddvoices`, `git lfs pull`) instead of timing out.

## Risks / Trade-offs

- [Real synthesis is slow on CI runners; a long fixture might time out] → generous per-test timeout (180 s) in the full lane only, and the longest fixtures only in the nightly run.
- [Analysis thresholds flag legitimate synthesis behavior (breath noise in rests, pitch glides at note starts)] → measure only the middle of notes and rests, tune once in task 3.2 against current output, document each threshold.
- [`captureStream()` is not available in WebKit] → the probe's media-element path runs in Chromium; WebKit fast-lane scenarios assert playback via diagnostics and the UI only.
- [Cache eviction causes an LFS download] → one voice is about 74 MB; the nightly job refreshes the cache; the job logs cache hits so bandwidth use is visible.
- [Writing scenarios against today's UI means rewriting them in each UI change] → the page-object layer confines rewrites to locators; the later plans list their page-object updates as tasks.

## Migration Plan

No user-facing change. Land the fast lane first, then the full lane, then the deploy gate. If the full lane proves flaky, it can be made non-blocking (`continue-on-error`) on PRs while staying blocking for deploys, until fixed.
