---
name: browser-test-coverage
description: >
  Add, extend or run the automated browser scenarios for the MusicXML Singer web
  app (`musicxml-singer-with-oddvoices/e2e/`). Use when a task changes
  user-visible web behavior, reports a browser bug to reproduce first, mentions
  Playwright, device emulation, portrait or landscape layout checks, multitrack
  playback checks, accessibility scans, or asks whether a flow has browser
  coverage.
---

# Browser Test Coverage

Adapted from the choir-lms skill of the same name. The browser suite drives the
app in two lanes. The **fast lane** (`npm run e2e`) uses fake synthesis (one
generated tone per part; no voice files, WebAssembly or network) in Chromium
and WebKit at three viewports. The **full lane** (`npm run e2e:full`, tests
tagged `@full`) runs the production build with real oddvoices synthesis and
checks the whole pipeline: upload → generated audio (length, silence, pitch
against the part's JSON) → playback heard through the output probe →
downloads. The suite is introduced by the `e2e-browser-tests` OpenSpec change;
read `musicxml-singer-with-oddvoices/e2e/README.md` once it exists.

## When to use it

- **Bug report in the browser:** reproduce it as a failing scenario first, fix
  the code, keep the scenario as the regression test.
- **New or changed user-visible behavior:** add or extend a scenario in the same
  change. Vitest + Testing Library specs still come first for logic and single
  components; the scenario covers the flow a user sees.
- **"Is this covered?":** search the README list and `*.spec.ts` names under
  `e2e/` before answering.

## Workflow

1. Pick the nearest scenario in `e2e/` and copy its shape. One file per area and
   behavior: `<area>-<behavior>.spec.ts`.
2. Drive the app through the page object (`e2e/pages/app.ts`), never raw
   selectors in scenarios. Upload a fixture from `e2e/fixtures/`,
   `test_music_sheets/` or `src/oddVoiceJSON/tests/` through the real file
   input. Tag scenarios that need real synthesis `@full`.
3. Run it on the three reference projects: `phone-portrait` (390 × 844),
   `phone-landscape` (844 × 390), `desktop` (1440 × 900). Add the emulated
   `iPhone` / `Pixel` profiles for touch and device-scale checks.
4. Assert on what a user perceives: accessible roles and names, visible text,
   that controls are inside the viewport and at least 44 × 44 px, and that no
   element overflows horizontally.
5. For playback, assert what is heard with the output probe
   (`e2e/helpers/output-probe.ts`: RMS and per-frequency energy) plus the
   engine's diagnostics; for generated audio and downloads, use
   `e2e/helpers/audio-analysis.ts` against the part's oddvoices JSON.
6. Run an axe accessibility scan (`@axe-core/playwright`) on each new state.

## Running

```bash
npm run e2e -- --trace off
```

```bash
npm run e2e:full -- --trace off
```

```bash
npx playwright test e2e/<file>.spec.ts --project=phone-landscape --trace off
```

## Limits

Emulation does not reproduce the iOS ring/silent switch, lock-screen controls,
call interruptions, or real memory limits. List those as manual checks on a
real device in the change's `tasks.md`.
