# Browser tests

Playwright scenarios that drive the app the way a user does. Planned and tracked in
`openspec/changes/e2e-browser-tests/`; this file grows with that change (lanes, helpers, CI and
"how to add a scenario" are completed in its task 4.5).

## Lanes

| Lane | Command | Server | Synthesis | Projects |
| ---- | ------- | ------ | --------- | -------- |
| Fast | `npm run e2e` | `vite --mode e2e` (dev server) | fake: one sine tone per part (`src/oddvoices/fakeOddvoicesClient.ts`) | Chromium and WebKit × `phone-portrait` 390 × 844, `phone-landscape` 844 × 390, `desktop` 1440 × 900 |
| Full | `npm run e2e:full` | `vite preview` of `npm run build` | real oddvoices WebAssembly and voices | Chromium × `desktop`, `phone-portrait`; only scenarios tagged `@full` |

Run one project or file:

```bash
npm run e2e -- --project=chromium-desktop e2e/smoke.spec.ts --trace off
```

The cloud development environment has Chromium only; the WebKit projects run in CI.

## Setting up the full lane

`npm run e2e:full` checks its prerequisites first (`npm run check:full-lane`, `scripts/check-full-lane.mjs`) and
says how to get what is missing:

1. Emscripten, activated so `emcc` is on `PATH` (for example `source <emsdk>/emsdk_env.sh`).
2. The oddvoices submodule and its dictionary: `git submodule update --init --recursive`, then
   `git -C src/oddvoices/cpp/oddvoices lfs pull --include cmudict-0.7b`.
3. The module: `npm run build-oddvoices` (writes `src/oddvoices/js/`).
4. The voice (Git LFS), from the repository root:
   `git lfs pull --include "musicxml-singer-with-oddvoices/public/voices/air.voice"`.

It then builds into `dist-e2e/` (git-ignored; the tracked `dist/` is left alone) and serves that with `vite preview`.

## Writing scenarios

- Drive the app only through `pages/app.ts` (the page object). Never put selectors in a scenario.
- Upload fixtures from `fixtures.ts`.
- One file per area and behavior: `<area>-<behavior>.spec.ts`. Tag scenarios that need real synthesis `@full`.
- Fast-lane actions time out after 10 s, so a blocked control fails as an error, not a test timeout.

## Hearing playback

`helpers/output-probe.ts` records what the page outputs (RMS and the level at chosen frequencies, every 50 ms). In the
fast lane each part is one tone (`fakeToneForPart`), so a scenario checks which parts sound by their tones. Today's
players are `<audio>` elements, heard through `captureStream()`, which WebKit lacks: playback scenarios skip WebKit
until `multitrack-web-audio-playback` moves playback to Web Audio, which the probe hears in every browser.

## Audio checks (full lane)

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

Scores that fail for a known product reason are listed in the scenario's `KNOWN_FAILURES` with their follow-up.

## Fixtures

`fixtures/index.ts` lists them. `satb-short.musicxml` (4 parts, 16 s, Alto rest at 6–8 s) is the main one; its conversion
is pinned in `satb-short.oddvoices.json` by `src/oddVoiceJSON/tests/satbShort.test.ts`. After an intended conversion
change, run `npx vitest run -u` and review that file's diff.

## Naming gaps in today's UI

The page object works around these until the UI changes fix them. Each fix only needs the page
object updated.

| Control | Today | Fixed by |
| ------- | ----- | -------- |
| Play / Pause / Stop | buttons named `italic`, `underlined`, `color` in a group named `text formatting` | `multitrack-web-audio-playback` (transport bar) |
| Jump to | button also named `color`, plus a seconds field | `multitrack-web-audio-playback` (seek slider) |
| Per-part players | native `<audio controls>`, not in the accessibility tree | `multitrack-web-audio-playback` |
| Part | no container landmark; name is a level-6 heading after a "Part N" heading | `accessible-part-mixer-controls` (part card) |
| Voice | combobox with no accessible name | `accessible-part-mixer-controls` |
| Lyrics / Events / Debug Info | accordion buttons containing a nested "Copy" button | `accessible-part-mixer-controls` |
| Lyrics text area | no label | `accessible-part-mixer-controls` (lyrics dialog) |

## Known failures marked in scenarios

| Scenario | Project | Bug | Tracked in |
| -------- | ------- | --- | ---------- |
| `page-object.spec.ts` › changes a part's voice | `*-phone-portrait` | voice select half off-screen and covered at 390 px | `responsive-layout-and-design-tokens` follow-up F.1 |

A `test.fail` mark makes Playwright report the scenario once it starts passing; remove the mark then.
