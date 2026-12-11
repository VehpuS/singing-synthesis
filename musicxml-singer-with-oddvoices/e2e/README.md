# Browser tests

Playwright scenarios that drive the app the way a user does: upload a score, wait for each part's audio, play it,
listen to what the page outputs, download the files and check them. Introduced by the OpenSpec change
`openspec/changes/e2e-browser-tests/` (spec: `score-audio-pipeline`).

## Lanes

| Lane | Command | Server | Synthesis | Projects |
| ---- | ------- | ------ | --------- | -------- |
| Fast | `npm run e2e` | `vite --mode e2e` (dev server) | fake: one sine tone per part (`src/oddvoices/fakeOddvoicesClient.ts`); no voices, WebAssembly or worker | Chromium and WebKit × `phone-portrait` 390 × 844, `phone-landscape` 844 × 390, `desktop` 1440 × 900 |
| Full | `npm run e2e:full` | `vite preview` of a production build in `dist-e2e/`, and of a second build with `--base /singing-synthesis/` in `dist-e2e-base/` | real oddvoices WebAssembly and the `air` voice | Chromium × `desktop`, `phone-portrait`; `base-path` (desktop, second build) |
| Deploy gate | `npm run e2e:deploy` | `vite preview` of an existing Pages build (`E2E_DEPLOY_DIR`, default `dist`) under `/singing-synthesis/` | real | `base-path` only |

The fake synthesizer replaces the real client only in `--mode e2e` (a Vite plugin in `vite.config.ts`);
`npm run check:no-fake-client` proves a production build does not contain it.

### Scripts

| Script | Does |
| ------ | ---- |
| `npm run e2e` | fast lane, every scenario not tagged `@full` |
| `npm run e2e:full` | checks prerequisites, builds `dist-e2e/` and `dist-e2e-base/`, runs scenarios tagged `@full` or `@both` |
| `npm run e2e:deploy` | checks prerequisites, runs `@deploy` scenarios against `$E2E_DEPLOY_DIR` (no build) |
| `npm run check:full-lane` | the prerequisite check alone (`scripts/check-full-lane.mjs`) |
| `npm run typecheck:e2e` | type-checks `e2e/` (the app's `tsc` covers only `src/`) |

Extra arguments go after `--`. Run one file on one project:

```bash
npm run e2e -- e2e/smoke.spec.ts --project=chromium-desktop --trace off
```

The cloud development environment has Chromium only; the WebKit projects run in CI.

### Tags

| Tag | Meaning |
| --- | ------- |
| (none) | fast lane only |
| `@full` | needs real synthesis: full lane only |
| `@both` | runs in both lanes (fake audio in the fast lane, real in the full lane) |
| `@nightly` | full lane, only when `E2E_NIGHTLY=1` (needs the `cicada` voice too) |
| `@deploy` | also run by the deploy gate against the Pages build |

### CI (`.github/workflows/`)

| Job | Runs | When |
| --- | ---- | ---- |
| `e2e-fast` | `npm run e2e` (Chromium and WebKit) | every pull request touching the app, pushes to `main` |
| `e2e-full` | `npm run e2e:full` with the module from `build-wasm` and `air.voice` from a cache keyed by its Git LFS id | pull requests touching synthesis, conversion, playback, `e2e/`, the build or the workflow; pushes to `main`; manual runs |
| `e2e-full` nightly | the same with `E2E_NIGHTLY=1` (`air` and `cicada`) | daily at 02:17 UTC, or a manual run with `nightly` checked |
| deploy gate | `npm run e2e:deploy` on `dist_no_links/` | in the deploy workflow, before the Pages upload |

Reports and traces are uploaded as artifacts when a job fails.

## Setting up the full lane

`npm run e2e:full` checks its prerequisites first and says how to get what is missing:

1. Emscripten, activated so `emcc` is on `PATH` (for example `source <emsdk>/emsdk_env.sh`).
2. The oddvoices submodule and its dictionary: `git submodule update --init --recursive`, then
   `git -C src/oddvoices/cpp/oddvoices lfs pull --include cmudict-0.7b`.
3. The module: `npm run build-oddvoices` (writes `src/oddvoices/js/`).
4. The voice (Git LFS), from the repository root:
   `git lfs pull --include "musicxml-singer-with-oddvoices/public/voices/air.voice"` (and `cicada.voice` for
   `E2E_NIGHTLY=1`).

Builds go to `dist-e2e/` and `dist-e2e-base/` (git-ignored); the tracked `dist/` is left alone.

## Adding a scenario

1. Copy the nearest scenario. One file per area and behavior: `<area>-<behavior>.spec.ts`, with a comment naming
   the spec requirement it covers.
2. Drive the app only through the page object, `pages/app.ts` (`open`, `upload`, `partNames`, `waitAllReady`,
   `play`, `seek`, `downloadAudio`, `editLyrics`, `setVoice`, `playedAudioSha256`, …). It finds controls by role
   and accessible name. When the UI changes, change the page object, not the scenarios. Never put selectors in a
   scenario.
3. Upload fixtures from `fixtures/index.ts` (`FIXTURES`, `ALL_SCORES`, `SATB_SHORT_PINNED`).
4. Collect errors with `collectPageErrors(page)` (`helpers/page-errors.ts`: page errors, console errors, failed
   requests, HTTP ≥ 400) and assert the list is empty at the end.
5. Tag it (see Tags). Run it on all three viewports of the lane, and repeat a new scenario a few times
   (`--repeat-each=5`) before relying on it.
6. A bug found while writing a scenario is recorded as a follow-up in the change's `tasks.md`. If the scenario
   must show it, mark it `test.fail(condition, reason)` and add it to the table below.

Fast-lane actions time out after 10 s and full-lane actions after 15 s, so a blocked control fails as an error (which
`test.fail` can expect), not as a test timeout. Waits for generation pass their own, longer timeouts.

## Helpers

### Hearing playback

`helpers/output-probe.ts` records what the page outputs: RMS and the level at chosen frequencies, every 50 ms.
Install it before `open()` with `installOutputProbe(page, { frequencies })`, then `readProbe`, `firstSound`, `hasTone`.
In the fast lane each part is one tone (`fakeToneForPart`), so a scenario tells parts apart by their tones. Today's
players are `<audio>` elements, heard through `captureStream()`, which WebKit lacks: playback scenarios skip WebKit
until `multitrack-web-audio-playback` moves playback to Web Audio, which the probe hears in every browser.

### Audio checks (full lane)

`generation-audio-matches-score.spec.ts` generates every score in `ALL_SCORES` (this folder, `test_music_sheets/`,
`src/oddVoiceJSON/tests/`) and judges each part's WAV against its downloaded JSON with `checkPartAudio`
(`helpers/audio-analysis.ts`). Notes come from the JSON: each `noteOn` to the next `noteOff`, split where the pitch
changes mid-note (melismas). The thresholds are `AUDIO_THRESHOLDS`, tuned once (task 3.2) against oddvoices'
`air` voice; change one only with a reason in the pull request.

| Check | Threshold | Why |
| ----- | --------- | --- |
| Length | within 5% of the last event | measured exact (16.000 s for 16 s) |
| Note level | median 20 ms RMS in the note's middle 60% ≥ −55 dBFS | short and high notes measured down to −46 (part medians −27 to −32); this catches silence |
| Note dropout | no window in the middle 60% below −70 dBFS | consonants dip to about −55 |
| Pitch | notes ≥ 0.3 s: median of 5 YIN readings within 50 cents | measured +2 to +27 cents (vibrato about ±15) |
| YIN threshold | 0.15, falling back to 0.3 where 0.15 finds nothing | a quiet C♯6 needs 0.3; 0.3 everywhere let a glide pass as a short note's pitch |
| Rest | middle 60% of gaps ≥ 1 s at least 30 dB below the part's median note level | rests measured as digital silence |
| Distinct parts | parts with different notes must not have identical WAVs | |

The helpers have their own unit tests (`helpers/audio-analysis.test.ts`, run by `npm test`).

## Fixtures

`fixtures/index.ts` lists them. `satb-short.musicxml` (Soprano, Alto, Tenor, Bass; 16 s; Alto rest at 6–8 s; parts
start on C5, E4, G3, C3) is the main one. Its conversion is pinned in `satb-short.oddvoices.json` by
`src/oddVoiceJSON/tests/satbShort.test.ts`. After an intended conversion change, run `npx vitest run -u` and review
that file's diff. `two-voices.musicxml` has one part with two voices. `not-musicxml.xml` is well-formed XML that is not a score.

## Naming gaps in today's UI

The page object works around these until the UI changes fix them. Each fix only needs the page object updated.

| Control | Today | Fixed by |
| ------- | ----- | -------- |
| Play / Pause / Stop | buttons named `italic`, `underlined`, `color` in a group named `text formatting` | `multitrack-web-audio-playback` (transport bar) |
| Jump to | button also named `color`, plus a seconds field | `multitrack-web-audio-playback` (seek slider) |
| Per-part players | native `<audio controls>`, not in the accessibility tree | `multitrack-web-audio-playback` |
| Part | no container landmark; name is a level-6 heading after a "Part N" heading | `accessible-part-mixer-controls` (part card, F.1) |
| Voice | combobox with no accessible name | `accessible-part-mixer-controls` |
| Lyrics / Events / Debug Info | accordion buttons containing a nested "Copy" button | `accessible-part-mixer-controls` |
| Lyrics text area | no label | `accessible-part-mixer-controls` (lyrics dialog) |

## Known failures marked in scenarios

| Scenario | Where | Bug | Tracked in |
| -------- | ----- | --- | ---------- |
| `page-object.spec.ts` › changes a part's voice | `*-phone-portrait` | voice select half off-screen and covered at 390 px | `responsive-layout-and-design-tokens` F.1 |
| `edits-regenerate.spec.ts` › changing a part's voice | `full-chromium-phone-portrait` | same | `responsive-layout-and-design-tokens` F.1 |
| `generation-audio-matches-score.spec.ts` | `chord-example-2.xml`, `tempo-example.xml` (`KNOWN_FAILURES`) | no lyrics, so every part is silent | `e2e-browser-tests` F.5 |
| `invalid-upload.spec.ts` › is reported to the user | all | the error is uncaught and nothing is shown | `e2e-browser-tests` F.9 |
| `generation-audio-matches-score.spec.ts`, `src/oddVoiceJSON/tests/twoVoices.test.ts` (`it.fails`) | `two-voices.musicxml` | each voice listed twice; voice 2's words run together | `e2e-browser-tests` F.11, F.12 |

A `test.fail` mark makes Playwright report the scenario once it starts passing; remove the mark then.
