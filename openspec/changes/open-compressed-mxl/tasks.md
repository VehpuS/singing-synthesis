# Tasks: Open compressed .mxl scores

The user chose on Dec 22 (10:25 UTC) the built-in unzip (design Decision 2, option A) with a plain message on browsers too old for it (Decision 4), and no extra package. Decision 6 keeps its default: `load_musicxml` stays text-only (follow-up F.1). Built in small PRs, each merged on green CI.

## 1. Reading .mxl files

- [x] 1.1 The zip reader and the .mxl reader (Decisions 2 and 3): `src/scoreFiles/zip.ts` (end-of-central-directory record, entries with names, methods, flags, sizes and offsets from the central directory; one entry's bytes, inflated with `DecompressionStream("deflate-raw")` and stopped at a byte limit) and `src/scoreFiles/mxl.ts` (`readMxl(bytes, fileName)`: the container's first MusicXML `rootfile`, else the only MusicXML entry; UTF-8 or UTF-16 by byte order mark). A test helper `src/scoreFiles/testZip.ts` builds archives in the test with `CompressionStream` (stored and deflated entries, a data descriptor, a `mimetype` first, a comment after the end record). Unit tests: a deflated score with a container; a container without `media-type`; MusicXML 4.0 with `mimetype` and a PDF `rootfile` first; no container with one candidate, and with two (error); a score in a folder; UTF-16 LE and BE and a UTF-8 byte order mark; a data-descriptor entry; damaged archives (cut short, bad offset, corrupt deflate data); an encrypted entry and method 12 (errors); an archive inflating past the limit stops at it; no `DecompressionStream` (error). Each error is a `ScoreFileError` with Decision 4's message.
  - `src/scoreFiles/errors.ts` (`ScoreFileError`, the 25 MB limit, the messages), `zip.ts` (streams are built with `new ReadableStream`, since jsdom's `Blob` has no `stream()`), `mxl.ts` (`readMxl`, `decodeScoreText`; a container that can't be read counts as no container), `testZip.ts`; 24 tests in `mxl.test.ts`. Also checked by hand: music21's `bach/bwv66.6.mxl` reads to four parts through `readScore`. Not wired into the app yet (1.2).
- [x] 1.2 Uploads and drops (Decisions 1 and 4): `readScoreFile(file)` in `src/scoreFiles/index.ts` (zip signature → dynamic `import("./mxl")`, else text), `useSinger().loadFile` passes it to `loadScore`, and `loadScore` shows a `ScoreFileError`'s message in the upload alert and keeps the current score. Unit tests in `useSinger.test.ts`: an .mxl file loads the same parts as its .musicxml; an .mxl named .xml loads; a damaged .mxl shows its message, ends the loading state and keeps the loaded score; a plain .musicxml file is read as before. Check that the .mxl code is its own chunk in `vite build`.
  - `src/scoreFiles/index.ts` (`readScoreFile`, `scoreTextFromBytes`; `isZip` moved to `signature.ts` so the zip code stays out of the main chunk), `useSinger` (`loadFile` uses it; `loadScore` turns a `ScoreFileError` into the upload alert, ending the loading state and keeping the score). jsdom's `Blob` has no `arrayBuffer()`, so `src/tests/setup.ts` adds one with `FileReader`. Four tests in `useSinger.test.tsx`. The wasm modules can't be built here; CI's `vite build` shows the reader as its own chunk, `mxl-*.js`, 3.7 KB (1.7 KB gzipped).
- [x] 1.3 The agent tools (Decision 5): `load_score_from_url` reads bytes, keeps the 5 MB download limit, opens a zip through `readScoreFile`'s path, and fails with its message; the ".mxl can't be read yet" refusal goes. New descriptions in `definitions.ts`, .mxl in `content.ts` (the "uncompressed only" line goes), `SKILL.version` 1.6.0, `npm run agent-docs`. Unit tests in `AgentTools.test.tsx` (mocked fetch): an .mxl address loads; a damaged one fails with the upload's message; the over-5-MB download still fails. An eval case for an .mxl address in `e2e/webmcp-evals`.
  - `load_score_from_url` reads the response's bytes (5 MB limit on them) and passes `scoreTextFromBytes` to `loadScore` as a promise, so the page shows an .mxl's error before the tool returns it. `servedFiles.ts` lists skill 1.6.0. 17 eval cases now (not run: they need a model API key).

## 2. Docs and browser tests

- [x] 2.1 The guide and the page (Decision 7): `src/help/guide.ts` (Getting started, Free scores to try, When something goes wrong), the empty state's drop line, `npm run agent-docs` for `use.md`. `guide.test.ts` and the user-guide tests still pass. Tick the user guide's U.4 with a pointer to this change.
  - The troubleshooting line now says the app's error message says why a file doesn't open. The skill is unchanged by this task (it uses `STEPS`, not the guide).
- [x] 2.2 README: a "How a score is read" section in `musicxml-singer-with-oddvoices/README.md` (the zip signature, the container, the limit, the built-in inflater).
- [x] 2.3 Browser scenarios (fast lane): a checked-in `e2e/fixtures/satb-short.mxl` made from `public/samples/satb-short.musicxml` by `scripts/make-mxl-fixture.mjs` (a test checks it still matches the sample); upload it at the three viewports and see the four parts; drop it on desktop; upload a damaged copy and see the message with the loaded score kept (beside `invalid-upload.spec.ts`). Page object and `e2e/README.md`.
  - Changed from the plan: no checked-in .mxl or script. `e2e/compressed-upload.spec.ts` builds the archive in the test from `FIXTURES.satbShort` with `makeZip` (MusicXML 4.0 layout), so it can't drift from the sample; `AppPage.uploadBytes` uploads it. The empty-state scenario's drop line is updated. Playwright browsers can't be downloaded in this workspace, so the scenarios run in CI only.

## 3. Manual checks (the user)

- [ ] 3.1 iPhone, Safari: Upload MusicXML, pick an .mxl from the Files app (Downloads and iCloud Drive). It isn't greyed out, and the parts appear.
- [ ] 3.2 Android, Chrome: the same from the file picker (Downloads and Google Drive).
- [ ] 3.3 Real downloads: an .mxl from CPDL and one from MuseScore.com (OpenScore) open on a phone and on desktop.
- [ ] 3.4 Desktop: drag an .mxl from Finder or Explorer onto the window.

## Follow-ups

- [ ] F.1 `load_musicxml` takes an .mxl as base64 (design Decision 6), if the user wants agents that hold a file to pass it directly.
- [ ] F.2 Read UTF-16 uncompressed .musicxml files too (with a byte order mark), sharing the .mxl reader's decoding; `file.text()` assumes UTF-8 today.
- [ ] F.3 Make the app installable (it has no web app manifest today) and register it as a handler for .musicxml and .mxl files (`file_handlers`), so "Open with" on a computer opens the score in the app.
