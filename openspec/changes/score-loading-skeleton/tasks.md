# Tasks: A loading state while a score is read

## 1. Loading state

- [x] 1.1 `useSinger`: `readingScore`; async `loadScore` taking text or a promise of it, yielding a paint before `readScore`; stale loads dropped; `loadFile` and the samples go through it; unit tests
- [x] 1.2 `appStatus`: "Reading “file”…" while reading; unit test
- [x] 1.3 Theme: `MuiSkeleton` doesn't animate under reduced motion; unit test
- [x] 1.4 `ScoreSkeleton` (parts, desktop score column, transport) in `App`; upload and drop disabled while reading; component test
- [x] 1.5 Browser scenarios: upload shows the skeleton before the parts; a slow `?sample=` link shows the status, the skeleton and passes axe; page object and e2e README

## 2. Docs

- [x] 2.1 README: the loading state in "How the layout and theme work"

## 3. Manual checks (the user)

- [ ] 3.1 Upload a large score on an iPhone and an Android phone: the skeleton shows at once and the parts replace it

## Follow-ups

- [x] F.1 Read the score in a web worker, so a very large score doesn't block the page while it is read. Done (Moshe, Dec 22: "Let's address this follow up"): `src/scoreReading` (one worker kept for the app, reading on the page where workers are missing, can't start or stop; Decision 4); unit tests through a structured-clone fake worker; the upload scenario checks the worker starts.
- [x] F.2 The top bar's spinner looked like two rotations at once (Moshe, Dec 22, on his iPhone): MUI's indeterminate spinner rotates and also grows and shrinks its arc on its own timing. The theme now sets `disableShrink` on every `CircularProgress`, so it is one steady rotation; theme and StatusArea tests.
- [x ] F.3 Loading a sample before the singer has loaded gives an error that Retry can't clear, instead of the score's parts loading in order once the engine is ready (Moshe, Dec 22, on his iPhone: "if I load a tutorial before the engine loads, I get an unrecoverable error instead of the loading waterfall to occur in order"). Repro: open the page with a slow network and choose "Try a sample score" or a language demo at once.
  - Fixed Dec 22 (Moshe: "Start now"): a score chosen while the singer loads is listed at once, its parts wait for the singer as skeletons, and they are sung once it is ready, in order; after a failed load, Retry starts the singer and sings the parts again once it is ready. The sample buttons and Upload now work while the singer loads (disabled only if it failed). Unit tests in `useSinger.test.tsx`, browser test `e2e/score-before-singer.spec.ts`. The exact error on his iPhone wasn't seen here, so his check on the phone is what confirms it.
