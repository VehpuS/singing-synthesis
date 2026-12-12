# Tasks

All commands run in `musicxml-singer-with-oddvoices` unless a path says otherwise. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint. The feasibility spike (`synthesize_with_sinsy/wasm-spike/`, `WASM_FEASIBILITY.md`) is the reference for every build step.

## 1. Approval

- [ ] 1.1 Listen to the spike's SATB WAVs (soprano alone, all four mixed) and approve the Voice menu in design Decision 6: a screenshot of the open menu with the "oddvoices" and "Sinsy" groups in phone portrait, phone landscape and desktop; record changes in `design.md`

## 2. Engine build

- [ ] 2.1 `src/sinsy/cpp/Makefile`, `wasm_entry.cpp`, the two stand-in headers and `ecantorix-wasm.patch` (from the spike); `npm run build-sinsy` writes `src/sinsy/js/sinsy_wasm.{mjs,wasm,data}` (git-ignored); build with CI's emsdk version and record sizes
- [ ] 2.2 Commit the compiled English espeak-ng data subset under `src/sinsy/espeak-ng-data/` and `src/sinsy/scripts/build-espeak-data.sh` (native steps, records the source commit); the Makefile preloads it
- [ ] 2.3 A Node smoke test (`scripts/sinsy-smoke.mjs`) that sings a two-note uscore and checks the WAV header, length (±20 ms) and that a second fresh instance gives identical bytes; CI `build-wasm` runs `npm run build-sinsy`, the smoke test, checks the module is in `dist/assets`, and uploads `src/sinsy/js` for the full lane; `dev`, `build` and `build-github-pages` build it

## 3. Part input

- [ ] 3.1 `src/sinsyInput/` `generateUscoreForSplit` (design Decision 1) with unit tests: notes and rests, gaps become rests, tempo change (120 → 60 bpm gives the spec's 12 s), melisma as tie, wordless part on "ah", lower-casing and dropped characters, staccato, rounding against the running total over a long part
- [ ] 3.2 Make the uscore with the oddvoices JSON when a score is read (`SynthesisInput`), and show it in "Show conversion details" next to the events; component test

## 4. Engine client

- [ ] 4.1 `sinsy.worker.ts` and `sinsyClient.ts` (design Decision 4): compile once, fresh instance per `sing`, WAV bytes back, errors as worker errors; unit tests with a stubbed module factory (instance per call, data fetched once, failure surfaces)
- [ ] 4.2 `Voice.sinsy`, `voiceEngine()`, `SynthesisClient.sing(input, voice)` and `createRoutingClient` (design Decision 5); `useGenerateAudio` uses it; the fake client handles `sinsy`; unit tests for routing, lazy start (no Sinsy worker until used), `loadVoice` failure and Retry

## 5. Voice select

- [ ] 5.1 Group the Voice menu as approved in 1.1 (`ListSubheader` group labels, Sinsy secondary text, 44 px rows); component tests for group labels, option names and the closed value; axe and `layout-*` scenarios with the menu open in all three layouts
- [ ] 5.2 Fast-lane scenario `voice-sinsy.spec.ts` (`@both`): choose "sinsy" for the bass, it regenerates, the other parts keep their audio, no Sinsy request before the choice
- [ ] 5.3 Full-lane scenario `@full`: sing the SATB sample with the alto on Sinsy in Chromium; the alto WAV's length matches the soprano's within the spec's tolerance, and switching away and back gives identical bytes

## 6. Credits and docs

- [ ] 6.1 Copyrights footer: Sinsy (Nagoya Institute of Technology, modified BSD) and eSpeak NG (GPL v3); component test
- [ ] 6.2 README ("How to use the App" voice step, build commands, "How synthesis works" with both engines) and `CLAUDE.md` commands; verify they match the UI and scripts

## 7. Manual device checks

- [ ] 7.1 iPhone (Safari) and Android, both orientations: choose Sinsy for one part of the SATB sample, play the mix, check timing by ear against an oddvoices part, and note memory or speed problems with a long score
- [ ] 7.2 Listen on desktop: Sinsy alone and mixed with oddvoices; note syllables that come out wrong

## Follow-ups

<!-- Park unrelated findings here (one line each: what, where seen, repro). -->

- [ ] F.1 Hebrew: port `ecantorix.c`, `tn_fnds.c` and the `wavegen.c` hooks onto a newer espeak-ng that has Hebrew; size it first. Seen in the feasibility review.
- [ ] F.2 A uscore-only entry point calling `sinsy_ng_*` directly, dropping Sinsy's XML and score code from the module; measure the size saved. Seen in the feasibility review.
- [ ] F.3 `synthesize_with_sinsy/`: the repo's `.gitignore` dropped `libespeak-NG/phsource/{ustop,ufric,x,h,vocw}` and every `*.wav`, so the native phoneme data cannot be rebuilt from the repo alone. Seen in the feasibility review.
- [ ] F.4 `synthesize_with_sinsy/synthesisSoftware/Sinsy-NG-0.0.1/build/` (CMake cache, object files, `libsinsy.so`, `sinsyNG`) is committed; remove it and ignore it. Seen in the feasibility review.
- [ ] F.5 `synthesize_with_sinsy/setup.sh` lines 34 to 36 use `$a` where they mean `$1`. Seen in the feasibility review.

## Workflow follow-up

- Archive with `openspec archive sinsy-wasm-engine` after review.
