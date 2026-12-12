# Proposal: Sinsy as a second, optional singing engine

## Why

Every voice the app offers today is an oddvoices voice: 59 to 94 MB to download before the first part sings, and the same sampled timbre in three registers. The repo already holds an older experiment, `synthesize_with_sinsy/` (Sinsy-NG, which reads scores with Sinsy's MusicXML code and sings through a modified espeak-ng formant synthesizer), that only ran as a native command-line tool.

The feasibility review in `synthesize_with_sinsy/WASM_FEASIBILITY.md` (branch `docs/sinsy-wasm-feasibility`) found that:

- Sinsy-NG and its espeak-ng compile to WebAssembly with Emscripten almost unchanged, and sang each part of `satb-short.musicxml` in 25 to 50 ms under Node.
- The whole engine is about 0.65 MB gzipped (module plus English phoneme data), against 59 to 94 MB for one oddvoices voice.
- It needs one small C patch (a 1 GiB buffer per note grew the wasm heap past 1 GB), a fresh module instance per part (espeak keeps state between songs), and one part per call (Sinsy's reader sings every `<part>` one after the other).
- It is a formant, speech-synthesiser voice: expect it to sound robotic next to oddvoices. This espeak-ng (1.49.3-dev) has no Hebrew.

A small, fast, very different second engine is useful to singers who want a part now on a slow phone connection, and it is the first step toward choosing between engines rather than only between oddvoices voices.

Design skills consulted: `ui-consistency` (one voice control per part, same place in every layout, so the engine is a voice in that control rather than a second control), `laws-of-ux` (Hick's law: four choices in one list, grouped, beat a second picker), `modern-web-guidance` (a grouped listbox with group labels that screen readers announce), `apple-hig-ios` (menus over extra pickers on phones).

## What Changes

- A Sinsy WebAssembly module built next to the oddvoices one (`src/sinsy/cpp/Makefile`, `npm run build-sinsy`), from the sources already in `synthesize_with_sinsy/synthesisSoftware`, with the feasibility patch and a committed, compiled English espeak-ng data subset, so a build needs only `emcc`.
- A uscore generator that turns one split part's note events (the same split the app already makes for oddvoices) into Sinsy-NG's plain-text score at a fixed tempo of 60 bpm, so tempo changes are already in seconds.
- A `SynthesisClient` for Sinsy (a web worker that compiles the module once and sings each part in a fresh instance), and a client that sends each part to the engine of its voice.
- "Sinsy" as a fourth choice in each part's Voice select, under its own group label, with a short description ("English only, robotic, small download"). oddvoices "air" stays the default. The Sinsy module downloads only when a part first uses it.
- Credits for Sinsy (BSD) and espeak-ng (GPL v3) in the Copyrights footer, and the README updated.

Out of scope:

- Hebrew or any language other than English (needs a port of the singing code onto a newer espeak-ng; parked as a follow-up).
- Making Sinsy the default, or choosing an engine for the whole score at once.
- Sinsy's own MusicXML reader in the browser (the app's parser stays the only one), and HMM Sinsy (sinsy.jp) voices.
- Changes to playback, mixing, part cards beyond the Voice select, or the Python experiment in `synthesize_with_sinsy/`.

## Capabilities

### New Capabilities

- `synthesis-engines`: which engines can sing a part, how a part's voice picks its engine, when an engine is downloaded, and what the Sinsy engine must produce for a part.

### Modified Capabilities

None as spec requirements. The Voice select from `accessible-part-mixer-controls` (`part-cards`) gains a fourth option; its requirement ("labeled Voice, shows regeneration") is unchanged.

## Impact

- Code: new `src/sinsy/` (Makefile, wasm entry, patch, data, worker, client); new uscore generator beside `src/oddVoiceJSON/`; `Voice` gains `sinsy`; `SynthesisClient.sing` takes a part's synthesis input (oddvoices JSON and uscore) instead of only the oddvoices JSON; `useGenerateAudio` creates the routing client; `VoiceSelect` groups its options; `LicenseFooter`.
- Build and CI: `build-wasm` also runs `npm run build-sinsy` and uploads the Sinsy module for the full lane; `npm run dev`/`build` build both modules.
- Tests: unit tests for the uscore generator, the routing client and the worker protocol; a fast-lane scenario choosing Sinsy (fake synthesis); a `@full` scenario that sings the SATB sample with Sinsy in Chromium.
- Download size: about 0.65 MB gzipped, only for users who pick Sinsy.
- Depends on the feasibility branch's spike (`synthesize_with_sinsy/wasm-spike/`) for the patch and build steps; implement after it is merged, or copy the patch in task 2.1.
