# Tasks

All commands run in `musicxml-singer-with-oddvoices`. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint. Use the `browser-test-coverage` and `mobile-web-runtime-debugging` skills. This change goes first: the three UI plans build on it.

## 1. Harness (fast lane)

- [x] 1.1 Fake synthesis client (`src/oddvoices/fakeOddvoicesClient.ts`, shared `SynthesisClient` type with the real client) and `vite --mode e2e` alias; verify `npx tsc --noEmit` and that `npm run build` output contains no fake client code (grep the bundle in a script)
  - `src/oddvoices/synthesisClient.ts` (interface; the real `OddVoicesClient` implements it). The fake exports the same `OddVoicesClient` name and sings one 22.05 kHz mono sine per part at its first target frequency until its last event; unit-tested in `fakeOddvoicesClient.test.ts`.
  - `vite.config.ts`: a `resolveId` plugin, active only with `--mode e2e`, resolves the real client's file to the fake; `tsconfig.node.json` gained `target`/`lib` ES2020 so the config type-checks.
  - `scripts/check-no-fake-client.mjs` (`npm run check:no-fake-client`) fails if a build contains the fake's marker; added to the CI `build-wasm` job. Verified locally: the e2e build contains the fake and no worker (the check fails as it should); a production build (stub wasm files, no Emscripten here) has the worker and passes.
- [x] 1.2 Add `@playwright/test` and `@axe-core/playwright`; `e2e/playwright.config.ts` with fast-lane projects (Chromium and WebKit × `phone-portrait` 390 × 844, `phone-landscape` 844 × 390, `desktop` 1440 × 900) and full-lane projects; `npm run e2e` / `npm run e2e:full` scripts; `e2e/README.md`; verify an empty smoke test runs on every fast-lane project
  - `@playwright/test` pinned to 1.63.0 (the version of the browsers preinstalled in the cloud environment; CI installs its own), `@axe-core/playwright`, `@types/node` (e2e tsconfig only). `e2e/tsconfig.json`, lint covers `e2e/`, Vitest excludes `e2e/**/*.spec.ts`, `.env.e2e` sets the page title, results folders git-ignored.
  - `playwright.config.ts` (fast lane: `vite --mode e2e`, 6 projects) and `playwright.full.config.ts` (full lane: `vite preview`, `@full` only, 180 s timeout); both start their server from the app root. `npm run e2e:full` reports "No tests found" until 3.x adds `@full` scenarios.
  - `e2e/smoke.spec.ts` (loads, title, upload offered, no console errors) passes on the 3 Chromium projects. WebKit is not installed in this environment, so the 3 WebKit projects are first run in CI (task 4.1).
  - Needed F.1 (blocker) fixed first.
- [x] 1.3 Page object `e2e/pages/app.ts` (upload, parts, waitReady, play, pause, stop, seek, solo, mute, downloadAudio, downloadJson, editLyrics, setVoice) against today's UI, by role and accessible name; note in the README which current controls lack accessible names (recorded as follow-ups for `accessible-part-mixer-controls`, not fixed here)
  - `e2e/pages/app.ts` with every listed method (solo/mute throw "not in this UI yet" until the multitrack change), `e2e/fixtures.ts`, and the self-test `e2e/page-object.spec.ts`, which passes on the 3 Chromium projects (fast lane; WebKit in CI).
  - `e2e/README.md`: lanes, naming gaps in today's UI and the change that fixes each, known marked failures. One new follow-up for `accessible-part-mixer-controls` (part as a named region); the other gaps are already tasks there or in the multitrack change.
  - Found and fixed F.2 (blocker); found the phone-portrait voice-select layout bug, recorded as `responsive-layout-and-design-tokens` F.1 and marked `test.fail` on phone portrait.
  - Fast-lane config gained `actionTimeout: 10_000` so a blocked control fails as an error (a `test.fail` mark does not cover a test timeout).
- [x] 1.4 Fixtures: `e2e/fixtures/satb-short.musicxml` (4 voices, 8 bars at 120 bpm, lyrics, alto whole-bar rest) and `not-musicxml.xml`; Vitest conversion test for `satb-short` pinning its JSON so the browser suite can rely on it
  - `satb-short.musicxml`: Soprano/Alto/Tenor/Bass, one word per half note, Alto rests in bar 4 (6–8 s); parts start on C5, E4, G3, C3 (the fake synthesizer's tones, distinct for the Goertzel checks in 2.3). `not-musicxml.xml`: well-formed XML, not a score.
  - `src/oddVoiceJSON/tests/satbShort.test.ts` asserts part split, lyrics, note-on times, length and first pitches, and pins the whole conversion in `e2e/fixtures/satb-short.oddvoices.json` (`toMatchFileSnapshot`; same shape as the per-part JSON download, for 3.4). Changing one word fails it.
  - `e2e/fixtures.ts` moved to `e2e/fixtures/index.ts` (`FIXTURES.satbShort`, `notMusicXml`, `chordExample`).
- [x] 1.5 Fast-lane scenario `upload-generates-parts.spec.ts`: upload `satb-short` and a chord fixture; expected part names (incl. chord levels) appear and become ready; no console errors; verify it passes on all fast-lane projects
  - Passes on the 3 Chromium projects (×3 repeats, no flakes); WebKit runs in CI (4.1).
  - `e2e/helpers/page-errors.ts` collects page errors, console errors, failed requests and HTTP ≥ 400 (the spec's "no request fails"); smoke test uses it. Ignores media loads Chromium aborts after reading metadata (`ERR_ABORTED` on the 16 s WAVs; the URLs stay valid, checked).

## 2. Audio helpers

- [x] 2.1 `e2e/helpers/audio-analysis.ts`: WAV parsing, windowed RMS, YIN pitch, expected note windows from an oddvoices JSON; unit tests (run by Vitest) with generated WAVs: a 440 Hz tone reads 440 ± 1 Hz, silence reads below −90 dBFS, truncated WAV rejects
  - `parseWav` (8/16/24/32-bit PCM, 32-bit float, WAVE_FORMAT_EXTENSIBLE; mixes to mono; rejects truncated and non-WAV files), `rmsDbfs`/`windowedRms`/`rmsBetween`, `yinPitch`/`pitchAt` (parabolic interpolation), `centsBetween`, `expectedNotes`/`expectedLength`/`gapsBetween` from a part's JSON, and `AUDIO_THRESHOLDS` (design decision 2 values, the one place to tune them in 3.2).
  - `e2e/helpers/audio-analysis.test.ts`, 16 tests: also 24-bit and float stereo files, five pitches within 5 cents, a harmonic-rich tone reads its fundamental, noise and silence give no pitch, satb-short's Alto rest found at 6–8 s. Removing YIN's interpolation fails 3 of them.
  - `e2e/tsconfig.json`: `jsx` and `resolveJsonModule`, as the test imports the fake synthesizer's WAV writer and the pinned JSON.
- [x] 2.2 `e2e/helpers/output-probe.ts`: media-element (`captureStream`) and Web Audio (`connect` tap) paths, per-window RMS and Goertzel energy at given frequencies; self-test scenario with a page that plays a known tone through each path and reads it back
  - `installOutputProbe(page, { frequencies })` (init script), `readProbe`, `pageNow`, `clearProbe`, `firstSound`, `hasTone`. Per AudioContext a bus feeds a ScriptProcessor that records 50 ms frames (page time, RMS, Hann-windowed Goertzel level per frequency in dBFS). Media path: wrapped `play()` creates the probe context in the gesture and taps `captureStream()` on `playing`. Web Audio path: wrapped `connect`/`disconnect` mirror connections to the destination. Tap errors surface through `readProbe`.
  - Self-test `e2e/output-probe.spec.ts` (page served by `page.route`): a 330 Hz WAV through `<audio>` and a 440 Hz oscillator through Web Audio are each heard within 300 ms of the click, at the right level (median), without the other tone, and silent after pause (frames required). 60/60 over 10 repeats on the 3 Chromium projects; the media test is skipped on WebKit (no `captureStream`). Leaving the tap connected after `disconnect` fails the Web Audio test.
  - Measured: onset/offset frames and occasional media-capture glitches leak up to about −48 dBFS at other frequencies; steady frames about −68. Absence is therefore judged as scenarios do (`hasTone`, −40 dBFS), skipping the first and last frames.
- [x] 2.3 Fast-lane scenario `playback-all-parts-sound.spec.ts`: play `satb-short`; energy at all four part tones in the same windows within 300 ms of pressing play; pause stops output; Chromium only for the media-element path, documented
  - Part tones come from `fakeToneForPart` applied to the pinned conversion (`SATB_SHORT_PINNED`, now read from disk in `e2e/fixtures/index.ts`; Playwright's ES modules can't import JSON without an attribute). Asserts all four tones in the same frames within 300 ms of play, at most one frame afterwards missing a part, no tone after pause (frames required), no page errors.
  - 15/15 over 5 repeats on the 3 Chromium projects; skipped on WebKit with the reason (README "Hearing playback"). Expecting a tone no part plays fails it.

## 3. Full lane (real synthesis)

- [x] 3.1 `e2e:full` prerequisite check (compiled module present, voice files not LFS pointers) with actionable messages; full-lane web server = production build via `vite preview`; verify `satb-short` generates all parts locally with real synthesis
  - `scripts/check-full-lane.mjs` (`npm run check:full-lane`): module files (`oddvoices_wasm.mjs/.wasm/.data`), data file ≥ 1 MB (not built from the dictionary's LFS pointer), voices in `public/voices` not LFS pointers (default `air`; voices as arguments, e.g. `cicada` for the nightly run); each problem with the commands that fix it.
  - `npm run e2e:full` = check, `vite build --outDir dist-e2e` (git-ignored: `dist/` is tracked in git and must not be rebuilt by tests), then Playwright; the full config previews `dist-e2e`.
  - Verified here (Emscripten 7.0.4 installed with emsdk outside the repo; submodule, dictionary and `air` fetched): `satb-short` generates all four parts in about 4 s with real synthesis on both full-lane projects, no page errors.
  - For 3.2's tuning, measured on that output (48 kHz mono, 16-bit): every part exactly 16.000 s; pitch at each note's middle +2 to +27 cents; the Alto rest is digital silence; part median RMS −27 to −32 dBFS, but the quietest 20 ms window in a note's middle 60% ranges −26 to −54 dBFS (consonants), so "every window ≥ −40 dBFS" would fail correct audio: judge a note's core by its median or a lower floor instead.
- [x] 3.2 `generation-audio-matches-score.spec.ts` `@full`: every fixture generates; each part's WAV passes length, note-RMS, rest-silence and pitch checks against its JSON; tune thresholds once against current output and document each in `e2e/README.md`
  - `checkPartAudio(wav, json)` in `e2e/helpers/audio-analysis.ts` returns the problems found (length, note median level and dropout floor, pitch as a median of 5 YIN readings, rest silence, no sung notes); unit tests synthesize ideal audio for satb-short's Alto and break one thing at a time. The scenario adds "different notes, identical audio".
  - `ALL_SCORES` (fixtures/index.ts) reads every score from the three fixture folders: 16 today.
  - Tuning found an analysis bug, not a product one: `expectedNotes` ignored pitch changes during a note (melismas, e.g. `aaToAhTest`, `lyricsSpanningMultipleNotesAndOoos`); it now splits there (unit test). Thresholds changed from the design: note level is a median ≥ −55 dBFS plus a −70 floor (design: every window ≥ −40, which correct consonants and quiet high notes fail); YIN 0.15 with a 0.3 fallback. Table and reasons in `e2e/README.md` "Audio checks".
  - Result: 14 scores pass on both full-lane projects (twice, 32/32 including expected failures); `chord-example-2.xml` and `tempo-example.xml` are marked known failures (F.5).
- [ ] 3.3 `playback-real-audio.spec.ts` `@full`: output starts within 300 ms of play, stops on pause, stop returns position to 0:00, seek continues from the new time
- [ ] 3.4 `downloads.spec.ts` `@full` (and fast): WAV and JSON file names per the spec (incl. a split part); WAV SHA-256 equals the played source; JSON equals the pinned conversion for the fixture
- [ ] 3.5 `edits-regenerate.spec.ts` `@full`: edit lyrics → the part regenerates, its new WAV differs and its JSON has the new lyrics; a second test tagged `@nightly` changes the voice to `cicada` (only the nightly run fetches that voice) → the part regenerates and its WAV differs
- [ ] 3.6 `base-path.spec.ts` `@full @deploy`: build with `--base /singing-synthesis`, serve under that path, generate `satb-short`; verify voice and wasm requests resolve under the base path
- [ ] 3.7 `invalid-upload.spec.ts`: upload `not-musicxml.xml`; record today's behavior; if it crashes or hangs, record a follow-up with the observed behavior instead of fixing it here

## 4. CI

- [ ] 4.1 `e2e-fast` job in `test-musicxml-singer-with-oddvoices.yml` with Playwright browser cache and report/trace artifacts on failure; verify it runs and passes on this PR, including the 3 WebKit projects, which have not run anywhere before this (no WebKit in the cloud dev environment)
- [ ] 4.2 `build-wasm` uploads the compiled module as an artifact; `e2e-full` job consumes it, restores voices from an `actions/cache` keyed by LFS object ids (fetching only `air.voice` on a miss), runs on the path filter and on `main`; verify a cache hit on the second run and the LFS bytes fetched in the job log
- [ ] 4.3 Nightly schedule running the full lane with all voices and fixtures; verify with `workflow_dispatch`
- [ ] 4.4 Deploy gate: the deploy workflow runs `npm run e2e:full -- --grep @deploy` against its Pages build before uploading; verify on a dispatch run
- [ ] 4.5 Document the lanes, scripts, tags and how to add a scenario in `e2e/README.md`, the app README's testing section and the root `CLAUDE.md` commands; update the `browser-test-coverage` skill to match; verify the documented commands run as written

## Follow-ups

<!-- Park unrelated findings here (one line each: what, where seen, repro). -->

- [x] F.1 `useOddVoicesApp` logs "Failed to initialize OddVoices … worker terminated" when its effect is cleaned up before `init()` resolves (React StrictMode in `npm run dev`; any unmount during load): the `init()` `.catch` lacks the `cancelled` guard its voice-load `.catch` has (`src/oddvoices/index.tsx`). Seen in task 1.2: `e2e/smoke.spec.ts` fails its no-console-errors check on `vite --mode e2e`. Blocks 1.2 and 1.5. Fixed: `if (!cancelled)` guard; `src/oddvoices/useOddVoicesApp.test.tsx` (fails without the guard, passes with it) also covers a real init failure still being logged.
- [x] F.2 Under React StrictMode (`npm run dev`, so the whole fast lane) every part's `<audio>` and "Download Audio (.wav)" link pointed at a revoked blob URL: `useObjectUrl` created the URL in `useMemo` and revoked it in an effect cleanup that StrictMode runs on its simulated unmount (`src/components/Part/useObjectUrl.ts`). Seen in task 1.3: play did nothing (`MEDIA_ELEMENT_ERROR: Format error`, `ERR_FILE_NOT_FOUND`). Blocked 1.3. Fixed: the URL is created in the effect that revokes it; `useObjectUrl.test.tsx` (StrictMode case fails without the fix) also covers revoke-on-change and unmount. Production builds were not affected.
- [ ] F.3 `npm run build` copies `./voices` into `dist/voices` after Vite has copied `public/voices` there, so `cp -r` nests a second copy at `dist/voices/voices/` (~227 MB). The repo also keeps the voices twice: `voices/` (plain files, used by `build-github-pages`) and `public/voices/` (Git LFS, served in dev and preview). Seen in task 3.1 (reproduced the `cp` in a scratch folder). Decide which copy is the source and make both builds use it.
- [ ] F.4 `dist/` (an old static build) is tracked in git although CI builds and deploys; any local `vite build` dirties it. Seen in task 3.1. Consider untracking it.
- [ ] F.5 Scores without lyrics (`test_music_sheets/chord-example-2.xml`, `tempo-example.xml`) convert to parts with no `noteOn` events, so every part is generated silent and all their WAVs are identical; the user gets no hint why. Needs a product decision: sing a default vowel (for example "ah") when a note has no lyric, or tell the user the part has no lyrics. Seen in task 3.2; marked as known failures in `generation-audio-matches-score.spec.ts` (`KNOWN_FAILURES`), remove them when fixed.

## Workflow follow-up

- Archive with `openspec archive e2e-browser-tests` after review, creating the `score-audio-pipeline` main spec.
