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
tagged `@full` or `@both`) runs a production build with real oddvoices
synthesis and checks the whole pipeline: upload → generated audio (length,
silence, pitch against the part's JSON) → playback heard through the output
probe → downloads. `npm run e2e:deploy` runs the `@deploy` scenarios against a
GitHub Pages build. Read `musicxml-singer-with-oddvoices/e2e/README.md` first:
lanes, tags, CI, the page object, helpers and the known failures marked with
`test.fail`.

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
   selectors in scenarios; when the UI changes, change the page object. Upload
   fixtures from `e2e/fixtures/index.ts` (`FIXTURES`, `ALL_SCORES`) through the
   real file input. Collect errors with `collectPageErrors(page)` and assert
   none. Tag scenarios that need real synthesis `@full` (`@both` for both lanes).
3. Run it on the three reference viewports, as Playwright projects
   `chromium-phone-portrait` (390 × 844), `chromium-phone-landscape`
   (844 × 390), `chromium-desktop` (1440 × 900), and the `webkit-*` ones in CI
   (the cloud environment has Chromium only). Repeat a new scenario
   (`--repeat-each=5`) before relying on it.
4. Assert on what a user perceives: accessible roles and names, visible text,
   that controls are inside the viewport and at least 44 × 44 px, and that no
   element overflows horizontally.
5. For playback, assert what is heard with the output probe
   (`e2e/helpers/output-probe.ts`: RMS and per-frequency level, installed
   before `open()`); for generated audio and downloads, use
   `checkPartAudio` from `e2e/helpers/audio-analysis.ts` against the part's
   oddvoices JSON.
6. Run an axe accessibility scan (`@axe-core/playwright`) on each new state.
7. A bug the scenario finds that is not the task at hand: record it as a
   follow-up in the change's `tasks.md`, mark the scenario
   `test.fail(condition, reason)`, and list it in the README's known failures.

## Running

```bash
npm run e2e -- --trace off
```

```bash
npm run e2e:full -- --trace off
```

```bash
npm run e2e -- e2e/<file>.spec.ts --project=chromium-phone-landscape --trace off
```

## Limits

Emulation does not reproduce the iOS ring/silent switch, lock-screen controls,
call interruptions, or real memory limits. List those as manual checks on a
real device in the change's `tasks.md`.
