# Tasks

All commands run in `musicxml-singer-with-oddvoices` unless a path says otherwise. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint. The feasibility spike (`synthesize_with_sinsy/wasm-spike/`, `WASM_FEASIBILITY.md`) is the reference for every build step.

## 1. Approval

- [x] 1.1 Listen to the spike's SATB WAVs (soprano alone, all four mixed) and approve the Voice menu in design Decision 6: a screenshot of the open menu with the "oddvoices" and "Sinsy" groups in phone portrait, phone landscape and desktop; record changes in `design.md`
  - Approved 2026-12-12: the WAVs first, then the menu from screenshots of PR 46 (taken in CI by `layout-voice-menu.spec.ts`). The one change, options named by all they show, is recorded in Decision 6.

## 2. Engine build

- [x] 2.1 `src/sinsy/cpp/Makefile`, `wasm_entry.cpp`, the two stand-in headers and `ecantorix-wasm.patch` (from the spike); `npm run build-sinsy` writes `src/sinsy/js/sinsy_wasm.{mjs,wasm,data}` (git-ignored); build with CI's emsdk version and record sizes
  - Done together with 2.2, since the module cannot sing without the data. `src/sinsy/cpp/`: the Makefile compiles the eSpeak NG and Sinsy-NG sources in place from `synthesize_with_sinsy/synthesisSoftware/` (no copy), except `ecantorix.c`, which is copied into `build/` and patched. `include/config.h` is written by hand from the native configure output (no autotools in the build); `shims/` holds the libsndfile and libsamplerate stand-ins. Only `_sinsy_sing_uscore` is exported (design Decision 2).
  - `ENVIRONMENT`, `EXPORT_ES6`, `OUT_DIR` and `OUT_NAME` can be overridden; the Node smoke test (2.3) needs `ENVIRONMENT=node EXPORT_ES6=0 OUT_NAME=sinsy_wasm.cjs` (`.cjs` because the app's package is `"type": "module"`), because Emscripten 3.1.6's ES module output calls `require` under Node.
  - Built with Emscripten 3.1.6 (Ubuntu's package) in this slice: `sinsy_wasm.wasm` 540 KB (208 KB gzipped), `.data` 779 KB (423 KB gzipped), loader 90 KB. With CI's current emsdk (2.3): `.wasm` 546 KB (214 KB gzipped), `.data` 779 KB (423 KB gzipped), loader 67 KB; the smoke test sang 3 s in 21 ms, then 5 ms in a fresh instance, with a 16 MB heap.
  - Checked under Node with a Node build: a 3-second uscore (note, rest, note at tempo 60) gave exactly 3.000 s of 22,050 Hz audio, a 16 MB heap, and byte-identical WAVs from two fresh instances.
- [x] 2.2 Commit the compiled English espeak-ng data subset under `src/sinsy/espeak-ng-data/` and `src/sinsy/scripts/build-espeak-data.sh` (native steps, records the source commit); the Makefile preloads it
  - The script fetches the missing phoneme sources from RealTimeSingingSynthesizer at a pinned commit, builds the fork natively and copies `phondata`, `phonindex`, `phontab`, `intonations`, `en_dict` and `lang/gmw/en` (788 KB); `SOURCE.txt` records both sources. The compiled files are byte-identical to the spike's.
  - Voice variants (`voices/!v`) and MBROLA voices are left out: the "en" voice gave byte-identical audio without them.
- [x] 2.3 A Node smoke test (`scripts/sinsy-smoke.mjs`) that sings a two-note uscore and checks the WAV header, length (±20 ms) and that a second fresh instance gives identical bytes; CI `build-wasm` runs `npm run build-sinsy`, the smoke test, checks the module is in `dist/assets`, and uploads `src/sinsy/js` for the full lane; `dev`, `build` and `build-github-pages` build it
  - `npm run test:sinsy-smoke` links a Node build (`src/sinsy/js-node/sinsy_wasm.cjs`, git-ignored; `.cjs` because the app's `package.json` is `"type": "module"`) from the same objects and runs `scripts/sinsy-smoke.mjs`: a 3-second uscore (note, rest, note) sung twice in fresh instances; checks the exit code, RIFF/WAVE 16-bit mono, 3 s ±20 ms, a heap under 64 MB and byte-identical output. Seen failing with a wrong expected length.
  - CI `build-wasm` builds the module, runs the smoke test, logs the gzipped sizes and uploads `src/sinsy/js` as `sinsy-wasm`. The workflow also runs on changes under `synthesize_with_sinsy/synthesisSoftware/`. `dev`, `build` and `build-github-pages` build it after oddvoices, so the deploy builds it too.
  - Moved to 4.1: checking the module is in `dist/assets`, since Vite only bundles it once the worker imports it.

## 3. Part input

- [x] 3.1 `src/sinsyInput/` `generateUscoreForSplit` (design Decision 1) with unit tests: notes and rests, gaps become rests, tempo change (120 → 60 bpm gives the spec's 12 s), melisma, wordless part on "ah", lower-casing and dropped characters, staccato, rounding against the running total over a long part
  - Melismas: the CLI's tie joins tied notes into one note at the last note's pitch, so Decision 1 now joins a same-pitch continuation into the previous note and sings a new pitch on the held syllable's vowel, guessed from the spelling. Checked under Node that `rest`, `note` and no final newline give the expected length.
  - Not checked by ear yet: how the vowel notes sound against the syllable before them (7.2).
- [x] 3.2 Make the uscore with the oddvoices JSON when a score is read (`SynthesisInput`), and show it in "Show conversion details" next to the events; component test
  - `readScore` adds `uscore` to each part (`ScorePart`), so the part list carries both inputs; `SynthesisInput` itself comes with the client in 4.2. The dialog shows "Sinsy input" as wrapped text between "Events" and "Debug information", and copies it as it is. Unit test in `readScore.test.ts`, component test in `ConversionDetailsDialog.test.tsx`; the dialog's axe scan in `a11y-axe.spec.ts` now covers the new section.

## 4. Engine client

- [x] 4.1 `sinsy.worker.ts` and `sinsyClient.ts` (design Decision 4): compile once, fresh instance per `sing`, WAV bytes back, errors as worker errors; unit tests with a stubbed module factory (instance per call, data fetched once, failure surfaces)
  - The worker's logic is `sinsyEngine.ts` (`createSinsyEngine`), so it can be tested without a worker. It hands Emscripten the compiled module through `instantiateWasm` and a copy of the fetched data through `getPreloadedPackage`. Checked against the real Node build: two songs fetched the `.wasm` and `.data` once, made two instances, gave identical 3.000 s WAVs, and still sang with `locateFile` pointing nowhere, so neither file is fetched again.
  - Moved to 4.2: the `dist/assets` check, since nothing in the app imports `SinsyClient` until the routing client does. The tempo constants moved to `src/sinsyInput/constants.ts` so the worker does not bundle the score reader.
- [x] 4.2 `Voice.sinsy`, `voiceEngine()`, `SynthesisClient.sing(input, voice)` and `createRoutingClient` (design Decision 5); `useGenerateAudio` uses it; the fake client handles `sinsy`; unit tests for routing, lazy start (no Sinsy worker until used), `loadVoice` failure and Retry; CI `build-wasm` checks the Sinsy `.wasm`, `.data` and worker are in `dist/assets` (moved from 2.3 and 4.1)
  - `Voice.sinsy` is in the enum, but the Voice menu lists `menuVoices` (the oddvoices voices) until 5.1, so nothing in the app picks Sinsy yet. Engine clients implement `OddVoicesEngineClient` and `SinsyEngineClient`; `createRoutingClient` (`src/oddvoices/routingClient.ts`) is the app's `SynthesisClient`. After a failed Sinsy start, the next `loadVoice` (the part's Retry) replaces the Sinsy client with a new one, since a worker that failed to load never answers. `useGenerateAudio` keys a part's request on its whole `SynthesisInput`. Unit tests in `routingClient.test.ts`, `useOddVoicesApp.test.tsx`, `useGenerateAudio.test.tsx` and `fakeSinsyClient.test.ts`.
  - The fake is `src/sinsy/fakeSinsyClient.ts`, swapped in by the same Vite plugin; it carries the same marker, so `check:no-fake-client` covers it.
  - Since the app now bundles the Sinsy worker, every real build needs the module: `build-wasm` builds it before `vite build`, `e2e-full` downloads the `sinsy-wasm` artifact, `scripts/check-full-lane.mjs` checks for it, and the full lane's path filter includes `src/sinsy/**` and `src/sinsyInput/**` (part of 5.3, done here).

## 5. Voice select

- [x] 5.1 Group the Voice menu as approved in 1.1, listing every voice in place of `menuVoices` (`ListSubheader` group labels, Sinsy secondary text, 44 px rows); component tests for group labels, option names and the closed value; axe and `layout-*` scenarios with the menu open in all three layouts
  - `voiceGroups` and `voiceDescriptions` in `oddvoicesUtils.tsx` replace `menuVoices`. A group label takes none of the props MUI `Select` gives its children, so it is not an option and a click on it chooses nothing; it is a `role="group"` owning its options (`aria-owns`) and is skipped by the arrow keys (`muiSkipListHighlight`).
  - Options are named by all their text, so the Sinsy option's name starts "sinsy" and goes on with its description (axe `label-content-name-mismatch` flagged a name of "sinsy" alone). The page object's `setVoice` matches the voice at the start of the name.
  - Tests: `VoiceSelect.test.tsx` (groups, owned options, names, closed value, label click, arrow keys), the axe scan in `a11y-axe.spec.ts` with the menu open, and `layout-voice-menu.spec.ts` (fits each layout, 44 px rows, keyboard), which also saves a picture of the open menu, uploaded as the `voice-menu-screenshots` artifact.
- [x] 5.2 Fast-lane scenario `voice-sinsy.spec.ts` (`@both`): choose "sinsy" for the bass, it regenerates, the other parts keep their audio, no Sinsy request before the choice
  - "Sinsy was used" is either lane's sign: the fast lane's fake Sinsy logs each start, init and sing to `globalThis.__fakeSinsyCalls` (`SINSY_CALLS`), and the full lane fetches the real module or worker (`sinsy_wasm`, `sinsy.worker`). Both are empty until the bass chooses "sinsy". The fake Sinsy tone is quieter than the fake oddvoices tone (`FAKE_SINSY_AMPLITUDE`), so a part switched to Sinsy plays different bytes in the fast lane too. Being `@both`, the scenario is also the first run of the real module in a browser.
- [x] 5.3 Full-lane scenario `@full`: sing the SATB sample with the alto on Sinsy in Chromium; the alto WAV's length matches the soprano's within the spec's tolerance, and switching away and back gives identical bytes
  - `voice-sinsy-real.spec.ts`: the alto's downloaded WAV lasts as long as the soprano's within 20 ms per minute, both have sound in the first half second (the score's first beat), and after switching to "air" and back to "sinsy" the alto plays and downloads the same bytes. The path filter and the `sinsy-wasm` artifact were already done in 4.2.

## 6. Credits and docs

- [x] 6.1 Copyrights footer: Sinsy (Nagoya Institute of Technology, modified BSD) and eSpeak NG (GPL v3); component test
  - Done with 4.2, since the deployed app bundles the Sinsy module from then on. Sinsy's copyright line comes from `Sinsy-NG-0.0.1/License` and eSpeak NG's from its sources' headers (`speech.c`); both licences link to the files in this repository, and the projects link to Sinsy-NG's and eSpeak NG's own repositories. Component test in `LicenseFooter.test.tsx`.
- [x] 6.2 README ("How to use the App" voice step, build commands, "How synthesis works" with both engines) and `CLAUDE.md` commands; verify they match the UI and scripts
  - The app README's intro, voice step (the two groups) and "Show conversion details" (Sinsy input) match the UI; "How to run the App?" lists `build-oddvoices`, `build-sinsy`, `test:sinsy-smoke` and the committed eSpeak NG data; "How synthesis runs" became "How synthesis works" with the routing client and an oddvoices and a Sinsy part. `CLAUDE.md` names both engines and the build and smoke-test commands, checked against `package.json`.

## 7. Manual device checks

- [x] 7.1 iPhone (Safari) and Android, both orientations: choose Sinsy for one part of the SATB sample, play the mix, check timing by ear against an oddvoices part, and note memory or speed problems with a long score
  - Passed 2026-12-22 (the user's phone tests).
- [x] 7.2 Listen on desktop: Sinsy alone and mixed with oddvoices; note syllables that come out wrong
  - Passed 2026-12-22 (the user: "Browser behavior looks great"), after the limiter, the high-note vowels and the melisma changes.

## Follow-ups

<!-- Park unrelated findings here (one line each: what, where seen, repro). -->

- [x] F.1 Hebrew: port `ecantorix.c`, `tn_fnds.c` and the `wavegen.c` hooks onto a newer espeak-ng that has Hebrew; size it first. Seen in the feasibility review.
  - Done by sinsy-languages 2.1: Sinsy now runs on stock eSpeak NG 1.52, which has Hebrew.
- [x] F.2 A uscore-only entry point calling `sinsy_ng_*` directly, dropping Sinsy's XML and score code from the module; measure the size saved. Seen in the feasibility review.
  - Done 2026-12-22: `src/sinsy/cpp/singer/uscore.c` is the module's entry point (`sinsy_sing_uscore`). It reads the uscore as Sinsy-NG's `bin/sinsy.cpp` did (same word splitting, quotes, backslashes, comments, ties) and writes the same WAV, so every test score, the six language demos and mixed-language and melisma scores sing byte for byte as before. Sinsy-NG's CLI, its `lib/` (MusicXML, score, Japanese, HTS) and the libsndfile and libsamplerate stand-ins are no longer compiled, and the module no longer reads anything from `synthesize_with_sinsy/`. `.wasm` 549 KB to 387 KB (215 KB to 158 KB gzipped) with Emscripten 3.1.6. Two differences: an unknown voice returns 1 instead of exiting the module, and the CLI's unused `resample` command is not read.
- [x] F.3 `synthesize_with_sinsy/`: the repo's `.gitignore` dropped `libespeak-NG/phsource/{ustop,ufric,x,h,vocw}` and every `*.wav`, so the native phoneme data cannot be rebuilt from the repo alone. Seen in the feasibility review.
  - Dropped 2026-12-22: the app's eSpeak data is now built from the vendored upstream eSpeak NG 1.52 (sinsy-languages 2.1), so only the old native experiment in `synthesize_with_sinsy/` needs these files.
- [x] F.4 `synthesize_with_sinsy/synthesisSoftware/Sinsy-NG-0.0.1/build/` (CMake cache, object files, `libsinsy.so`, `sinsyNG`) is committed; remove it and ignore it. Seen in the feasibility review.
- [x] F.5 `synthesize_with_sinsy/setup.sh` lines 34 to 36 use `$a` where they mean `$1`. Seen in the feasibility review.
- [x] F.6 Sinsy-NG's uscore reader (`bin/sinsy.cpp`, `CommandHandler::parseCMD`) reads `argv[0]` of an empty line, which it always gets once at the end of the file (undefined behavior; harmless so far). Seen in 2.1 while reading the reader.
  - Fixed 2026-12-22: `parseCMD` returns on a line with no command. `scripts/sinsy-smoke.mjs` sings the smoke score again with blank and space-only lines between its commands and at the end, and checks the bytes are the same.
- [x] F.7 Guess a melisma's vowel from eSpeak's own phonemes for the syllable rather than its spelling (`love` gives `oh` today). Needs a second export from the module; eSpeak's `[[...]]` phoneme input gave different audio from the plain word in a quick check during 3.1, and `[[oU]]` came out as two syllables.
  - Done as sinsy-languages 4.3 (2026-12-22): the engine keeps the vowel eSpeak makes for the held syllable, in every language.
- [x] F.8 "Edit lyrics" changes only the oddvoices lyrics; a part sung by Sinsy keeps the score's syllables. Map edited words back onto the notes for Sinsy, or say in the dialog that edits apply to oddvoices voices only. Seen in 3.2. Done: saved lyrics are split into syllables at spaces and hyphens and sung one per note that starts a syllable (every note of a wordless part); a short list holds its last syllable, extra syllables are not sung, and "Restore generated lyrics" gives back the score's own syllables. The lyrics field says how many syllables a Sinsy part sings and how many the lyrics have. Lyrics in other writing systems still sing "ah" until sinsy-languages 4.1.

## Workflow follow-up

- Archive with `openspec archive sinsy-wasm-engine` after review.
