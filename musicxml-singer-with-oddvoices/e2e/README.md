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
| `e2e-full` | `npm run e2e:full` with the module from `build-wasm` (the voices come with the checkout) | pull requests touching synthesis, conversion, playback, `e2e/`, the build or the workflow; pushes to `main`; manual runs |
| `e2e-full` nightly | the same with `E2E_NIGHTLY=1` (`air` and `cicada`) | daily at 02:17 UTC, or a manual run with `nightly` checked |
| deploy gate | `npm run e2e:deploy` on `dist_no_links/`, then the discovery check with the root files rebuilt from it | in the deploy workflow, before the Pages upload |
| discovery check | `scripts/agent-docs/check-discovery.mjs` on the live host | after each Pages deploy, and daily (`check-agent-discovery.yml`) |
| ora score (report only) | `ax audit` on the live host, summarized by `scripts/agent-docs/audit-summary.mjs` | after each Pages deploy (fresh scan), and daily (`check-agent-discovery.yml`, job `ora-audit`); never fails the run |
| WebMCP audit (report only) | `ax webmcp-audit` on the pull request's page (fake synthesis, the runner's Chrome) | on pull requests (test workflow, job `webmcp-audit`); never fails CI |

Reports and traces are uploaded as artifacts when a job fails.

#### Reading the results

On a pull request, the list of checks has one line for each kind of test: "Type check and lint", "Unit tests", "Build
WebAssembly modules and app, Sinsy smoke test", and the two browser lanes. For the counts, open any of them and choose
**Summary** at the top left. That page has a section for each kind of test, below the diagram and the annotations (you
need to be signed in to GitHub to see them):

- **Unit tests:** passed, failed and skipped by folder (`src/oddVoiceJSON`, `src/components`…); open "Every test file"
  for each file.
- **Browser tests:** the same by browser and screen; open "Every test file, by browser and screen" for each file, and
  the list under it for why tests were skipped.
- Failed and flaky tests come first, with the first line of the error. Failures are also marked on the pull request's
  changed files.

`scripts/ci/test-summary.mjs` writes these from the JSON reports of Vitest and Playwright. In CI, what passing code
prints to the console is left out of the unit tests' log; to see it, re-run the job with "Enable debug logging" ticked.

## Setting up the full lane

`npm run e2e:full` checks its prerequisites first and says how to get what is missing:

1. Emscripten, activated so `emcc` is on `PATH` (for example `source <emsdk>/emsdk_env.sh`).
2. The oddvoices submodule and its dictionary: `git submodule update --init --recursive`, then
   `git -C src/oddvoices/cpp/oddvoices lfs pull --include cmudict-0.7b`.
3. The module: `npm run build-oddvoices` (writes `src/oddvoices/js/`).
4. The voices, `public/voices/air.voice` (and `cicada.voice` for `E2E_NIGHTLY=1`): plain files in git, so any
   checkout has them.

Builds go to `dist-e2e/` and `dist-e2e-base/` (git-ignored), so they never overwrite `dist/`.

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

### Tools for agents (WebMCP)

`helpers/model-context.ts` adds a stand-in for `document.modelContext` before the app runs; it keeps what the page
registers and calls a tool's `execute` with the input and `{ signal }`, as Chrome does. Call `stubModelContext(page)`
before `open()`, then `app.agentToolNames()` and `app.callAgentTool(name, args)`. `agent-tools.spec.ts` uses it.
`webmcp-evals/` holds the evals for an agent's tool choice; they need a model API key and aren't run in CI (see its
README).

### Hearing playback

`helpers/output-probe.ts` records what the page outputs: RMS and the level at chosen frequencies, every 50 ms.
Install it before `open()` with `installOutputProbe(page, { frequencies })`, then `readProbe`, `firstSound`, `hasTone`.
In the fast lane each part is one tone (`fakeToneForPart`), so a scenario tells parts apart by their tones. The app
plays through one Web Audio graph (`src/playback/engine.ts`), which the probe hears in every browser. The probe's
media-element path (`captureStream()`, not in WebKit) is only used by its own self-test now.

### Playback diagnostics

The playback engine exposes a read-only `window.__playbackDiagnostics` (`src/playback/diagnostics.ts`) in every
build, since the full lane tests the production build: state, shared position, score length, loaded parts, each
part's effective gain after mute and solo, and the SHA-256 of the WAV each part plays. The page object reads the
position, `isPlaying`, `partGain` and `playedAudioSha256` from it; everything else goes through the UI.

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

## Accessibility helpers

- `helpers/axe.ts`: `axeViolations(page, { include })` runs axe with the WCAG 2.2 A and AA rules and returns "rule (impact): target" lines, so `expect(...).toEqual([])` names what failed and where.
- `helpers/targets.ts`: `targetProblems(page, { min, within })` lists visible controls smaller than 44 × 44 px (or `min`) and any two controls that overlap. A visually hidden native input (MUI's slider) is measured by the control that draws it, and links in running text are skipped (WCAG's inline exception).

`a11y-helpers.spec.ts` checks both on fixed pages: an unlabeled icon button, a 24 px button, overlapping buttons, and clean versions of each.

## Fixtures

`fixtures/index.ts` lists them. `satb-short.musicxml` (Soprano, Alto, Tenor, Bass; 16 s; Alto rest at 6–8 s; parts
start on C5, E4, G3, C3) is the main one. Its conversion is pinned in `satb-short.oddvoices.json` by
`src/oddVoiceJSON/tests/satbShort.test.ts`. After an intended conversion change, run `npx vitest run -u` and review
that file's diff. `two-voices.musicxml` has one part with two voices. `two-verses.musicxml` has one part with two verses and a repeat with two endings. `six-parts.musicxml` is `satb-short` plus copies of its Soprano and Bass ("Soprano 2", "Bass 2"), for layout checks. `not-musicxml.xml` is well-formed XML that is not a score. `night-train.ustx` (OpenUtau) and `sakura-shift-jis.ust` (UTAU) are songs written for these tests; no one else's song goes in the repository. Compressed .mxl scores are made in the scenario from these fixtures with `makeZip` (`src/scoreFiles/testZip.ts`) and uploaded with `AppPage.uploadBytes`, so no binary fixture can drift from its source (`compressed-upload.spec.ts`). The empty state's "Try a sample score" loads a copy of `satb-short.musicxml` from `public/samples/`, and "Try a language demo" loads one of the `language-*.musicxml` melodies there; like any score, its part keeps the voice it had (air by default).

## The app shell in the page object

The app is a fixed-height shell (`AppShell`): a top bar (`banner`), the part list (`main`, which scrolls on its own; the page does not), the score pane and the docked transport (`group` "Playback"). Layout-dependent steps go through the page object:

- `upload()` sets the first file input (the top bar and the empty state each have one; both are hidden).
- `openScore()` presses the top bar's "Score" toggle (the score is shown by default on desktop); `scorePane()` is the pane (a `dialog` in phone portrait, a `region` elsewhere); `chooseScoreAppearance()` picks Match theme, Light page or Dark page in its header.
- `openAbout()` opens About below the parts on phones, or from the top bar's "More" menu on desktop.
- `scrollToEnd()` scrolls `main` as well as the window; `controlsInEdges({ pinnedOnly })` treats controls outside every scrolling region as pinned (the bars).

Layout scenarios: `layout-no-horizontal-scroll`, `layout-safe-areas`, `layout-phone-landscape`, `layout-rotate-keeps-state`, `score-placement`, `score-dark-mode`, `empty-state`. `theme-reduced-motion` and `layout-zoom-200` cover the motion setting and 200% zoom (task 6.2). `a11y-axe` scans every state (empty, generating, ready, playing, score open) in both colour schemes with axe (WCAG 2.2 A and AA rules); generating is held with the fake client's `HOLD_SYNTHESIS` hook.

## Naming gaps in today's UI

None at the moment. The page object used to work around the ones below; each fix only needed the page object updated.

Fixed by `accessible-part-mixer-controls` 4.1–4.4: lyrics are edited in a dialog ("Edit lyrics: <part>") whose field is labeled "Lyrics"; downloads, Copy lyrics and the conversion details live in each card's "More actions for <part>" menu; `waitReady()` reads the card's `data-part-state`.

Fixed by `accessible-part-mixer-controls` 2.3: each part is a region (`section`, id `part-<index>`) named by its level-2 heading, so `part(name)` is `getByRole("region", { name })` and `partNames()` reads the regions' headings.

Fixed by `responsive-layout-and-design-tokens` 6.1 (axe): the voice select is named "Voice for <part>", and each Copy button sits beside its content instead of inside the accordion button (since 4.3, in the conversion details dialog: "Copy events", "Copy debug information").

## Known failures marked in scenarios

None at the moment.

When a scenario reproduces a known bug that is not fixed in the same change, mark it with `test.fail(condition, reason)`, list it here (scenario, where, bug, tracked in) and track the bug as a follow-up in the owning change. A `test.fail` mark makes Playwright report the scenario once it starts passing; remove the mark then.

## Writing a test

The shared `browser-tests` skill reads these conventions from here.

- One file per area and behavior, named `<area>-<behavior>.spec.ts`. Copy the shape of the nearest spec.
- Drive the app through the page object (`e2e/pages/app.ts`), never raw selectors in specs; when the UI changes, change the page object. Upload fixtures from `e2e/fixtures/index.ts` (`FIXTURES`, `ALL_SCORES`) through the real file input. Collect errors with `collectPageErrors(page)` and assert none.
- Tag specs that need real synthesis `@full` (`@both` for both lanes).
- Run a new spec on the three reference viewports, the Playwright projects `chromium-phone-portrait` (390 × 844), `chromium-phone-landscape` (844 × 390) and `chromium-desktop` (1440 × 900); CI adds the `webkit-*` projects. Repeat it with `--repeat-each=5` before relying on it.
- Assert what a user perceives: accessible roles and names, visible text, controls inside the viewport and at least 44 × 44 px, no horizontal overflow. Run an axe scan (`@axe-core/playwright`) on each new state.
- For playback, assert what is heard with the output probe (`e2e/helpers/output-probe.ts`, installed before `open()`); for generated audio and downloads, use `checkPartAudio` from `e2e/helpers/audio-analysis.ts` against the part's oddvoices JSON.
- A bug a spec finds that is not the task at hand: record it as a follow-up in the change's `tasks.md`, mark the spec `test.fail(condition, reason)`, and list it under the known failures here.
