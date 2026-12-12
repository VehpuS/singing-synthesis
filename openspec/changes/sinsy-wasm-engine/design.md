# Design: Sinsy as a second, optional singing engine

## Context

See proposal.md (Why) and `synthesize_with_sinsy/WASM_FEASIBILITY.md` for the spike's measurements. Today `useGenerateAudio` creates one `SynthesisClient` (the oddvoices worker client, or the fake client in `vite --mode e2e` builds) and calls `sing(oddVoiceJson, voice)` for each split part (`SplitParams`: part, voice, chord level). The split's note events (`MusicXmlNoteEvent`: start in seconds, length in seconds, frequency, lyric syllable, staccato, rest) come from `createSplitOddVoiceJsonInputsFromMusicXml`, which already resolves tempo changes into seconds. The Voice select lists the `Voice` enum (`air`, `cicada`, `quake`), default `air`.

Sinsy-NG's CLI (`bin/sinsy.cpp`) takes a MusicXML file or a "uscore" text file. A uscore line is `note <ticks> <lyric> <midi pitch> <accent> <staccato> <tie> <slur> <syllabic> [breath]`, `rest <ticks>` or `voice <espeak language>`, with 960 ticks per beat at the tempo given by `-t`.

## Goals / Non-Goals

**Goals:**

- Sinsy sings any part the app can split, in the same time grid as the oddvoices audio, so parts from both engines play together in sync.
- Users who never pick Sinsy download nothing extra.
- Same failure, retry and regeneration behavior as an oddvoices voice.

**Non-Goals:**

- Hebrew and other languages; a newer espeak-ng.
- Shrinking the module further (dropping Sinsy's XML and score code); parked as a follow-up.
- Engine-wide settings (vibrato, formant shift, espeak voice variants).

## Decisions

### 1. Feed Sinsy uscore text generated from the app's split, not MusicXML

`generateUscoreForSplit({ splitParams, noteEvents })` (in `src/sinsyInput/`) filters the split's note events exactly as `generateOddVoiceJsonForSplit` does and writes one line per event, at a fixed tempo of 60 bpm so 960 ticks = 1 second:

- A note: `note <ticks> <syllable> <midi pitch from frequency> 0 <staccato 0/1> 0 0 0`.
- A melisma (a note with `lyricsChanged` false after a sung note): on the same pitch it is joined into the previous note; on a new pitch it is its own note, sung on the held syllable's vowel (`night` → `eye`, `la` → `ah`, `sea` → `ee`), guessed from the spelling by `sustainedVowelFor`. A rest ends the held syllable. Sinsy-NG's tie cannot carry a melisma: `bin/sinsy.cpp` joins tied notes into one note at the last note's pitch (found in 2.1), so the tie, slur and syllabic fields are always 0.
- A rest: `rest <ticks>`. A gap between one event's end and the next event's start also becomes a rest, so the audio stays on the score's clock.
- The first line is `voice en`.
- A split with no words sings `ah` on every note (`NO_LYRICS_SYLLABLE`), as oddvoices does.
- Syllables are lower-cased: `ecantorix.c` sings a capitalised syllable about 2.4 × louder, which would accent the first word of each line. Accents are removed and characters outside letters and apostrophes are dropped (a space or hyphen would split the line); a syllable with no Latin letters left is sung on `ah` rather than left silent.
- Ticks are rounded per event against the running total (the total is rounded, not each length), so a long part does not drift.
- The text has no newline after the last line, so Sinsy-NG's reader never meets the empty last line of F.6.

Alternatives:

- *MusicXML per part to Sinsy's own reader.* Lost: Sinsy ignores tempo marks (one `-t` for the whole song), sings every `<part>` one after another, and would need the app to write a split part back out as MusicXML; two parsers could also disagree on splits and lyrics.
- *Convert the oddvoices JSON.* Lost: the JSON keeps lyrics as one string for the whole part, and oddvoices aligns syllables to notes itself, so the syllable per note is gone.

### 2. Reuse the CLI's `main` as a library call

The module's entry point is the spike's `wasm_entry.cpp`: Sinsy-NG's unchanged `bin/sinsy.cpp` compiled with `-Dmain=sinsy_cli_main`, exported as `sinsy_sing_uscore(uscorePath, wavPath, tempo)`. The worker writes the uscore into the in-memory file system, calls it with tempo `60`, and reads the WAV back.

- *Alternative: a new entry that parses uscore and calls `sinsy_ng_*` directly.* Lost for now: it would drop Sinsy's XML and score code from the module (smaller, not measured) but is new C++ with no proof yet; parked as a follow-up once the engine ships.

### 3. Build like oddvoices, with committed phoneme data

`src/sinsy/cpp/Makefile` compiles the espeak-ng and Sinsy-NG sources from `synthesize_with_sinsy/synthesisSoftware/` (no second copy), applying `ecantorix-wasm.patch` into a git-ignored build directory, and links one module: `MODULARIZE`, `EXPORT_ES6`, `ENVIRONMENT=web,worker`, `ALLOW_MEMORY_GROWTH`, the two stand-in headers for libsndfile and libsamplerate, and `--preload-file` for the English data. Output goes to `src/sinsy/js/` (git-ignored), as oddvoices' does to `src/oddvoices/js/`. `npm run build-sinsy` runs it; `dev`, `build` and `build-github-pages` run it after `build-oddvoices`; `dev:skip-oddvoices` skips both.

The compiled English data subset (`phondata`, `phonindex`, `phontab`, `intonations`, `en_dict`, `lang`, `voices`; about 0.8 MB, 0.43 MB gzipped) is committed under `src/sinsy/espeak-ng-data/`, with `src/sinsy/scripts/build-espeak-data.sh` (the spike's native steps) to regenerate it.

- *Alternative: restore the missing `phsource` files in the repo and compile the data in every build.* Lost: needs autotools and a native build in CI and in `npm run dev`, and a fight with the repo's `**/*.wav` ignore rule.
- *Alternative: fetch the missing files from RealTimeSingingSynthesizer at build time (the spike's way).* Lost: every build would depend on a third-party repository being online and unchanged.

### 4. One compiled module, a fresh instance per part

`sinsy.worker.ts` compiles the `.wasm` once (`WebAssembly.compileStreaming`) and fetches the `.data` once, then for each `sing` request instantiates the module from the compiled `WebAssembly.Module` (about 5 ms) with the cached data, sings, reads the WAV and drops the instance. This is the only way the spike got identical audio for the same part sung twice; it also caps memory at one song's heap (16 to 20 MB).

- *Alternative: one long-lived instance with a state reset.* Lost: even with the patch's reset, espeak's internal state changed the second song (correlation 0.86 with a fresh run).
- *Alternative: a worker per part, in parallel.* Deferred: parts take 25 to 50 ms each, so one worker is fast enough; parallelism adds memory on phones for little gain.

### 5. Route by voice, behind the existing `SynthesisClient`

`Voice` gains `sinsy`, and `voiceEngine(voice)` maps it to `"sinsy"` and the others to `"oddvoices"`. `SynthesisClient.sing` takes `SynthesisInput` = `{ oddVoiceJson, uscore }` (both made when the score is read; the uscore is a few KB). `createRoutingClient({ oddvoices, sinsy })` implements `SynthesisClient`: `loadVoice(Voice.sinsy)` starts the Sinsy worker and loads its module (the "loading voice" status and Retry work as for a voice download), `sing` sends the input to the engine of the voice, `terminate` stops both. The Sinsy worker is created on first use, so nobody who never picks Sinsy downloads it. The e2e fake client learns the `sinsy` voice (a fixed tone, like its other voices) so the fast lane can choose it.

- *Alternative: an engine field next to the voice.* Lost: two coupled controls per part, and an engine with only one voice would make the second control a dead choice (see Decision 6).

### 6. Sinsy is one more option in the Voice select, in its own group

The menu lists two groups: "oddvoices" with air, cicada and quake, then "Sinsy" with one option, "sinsy", whose secondary text reads "English only · robotic · small download". Group labels are `ListSubheader`s (not focusable, skipped by the arrow keys, and each a `role="group"` that owns its options, so screen readers announce the group). The closed select shows "sinsy" like any voice. Same control, same place and same size in phone portrait, phone landscape and desktop, so no layout changes; the menu's rows stay 44 px tall.

Approved on 2026-12-12 (task 1.1): the user listened to the spike's WAVs and approved the open menu from screenshots in all three layouts, with one change from this text: each option is named by all it shows ("sinsy" then its secondary text), because axe requires an option's name to contain its visible label.

- *Alternative: a separate "Engine" select per part.* Lost: Hick's law and `ui-consistency` (a second control per part on every card, with one option on one side).
- *Alternative: a score-wide engine switch in the top bar.* Lost for now: mixing engines per part is free with the routing client, and a top-bar control costs room on phone portrait. Can come later as "use for all parts".

### 7. Credits

The Copyrights footer adds Sinsy (copyright Nagoya Institute of Technology, modified BSD) and eSpeak NG (GPL v3), with links. The combined module is GPL v3, like this repo.

## Layouts

No layout changes. The Voice select keeps its size and place in phone portrait (390 × 844), phone landscape (844 × 390) and desktop (1440 × 900); the open menu is MUI's popover in all three and must fit the viewport without scrolling the page (checked in `layout-*` scenarios with the menu open).

## Risks / Trade-offs

- **It sounds robotic.** Mitigation: never the default; the option says so; the user listens to the spike's WAVs before approving the UI (task 1.1).
- **Browser memory and iOS Safari.** Only measured under Node. Mitigation: a `@full` Chromium scenario, and a manual iPhone check (task 7.1) before calling it done.
- **Emscripten version.** The spike used Emscripten 3.1.6; CI uses a current emsdk. Task 2.1 builds with CI's version first.
- **Phoneme data drift.** The committed data must match the committed espeak-ng sources; the regenerate script records the commit it was built from.

## What emulation cannot verify

- How Sinsy sounds next to oddvoices in a real mix, by ear.
- Memory and timing on a real iPhone (Safari) and a mid-range Android phone, with a long score.
- Lock-screen and interruption behavior is unchanged (playback is not touched), but worth one pass with a Sinsy part.
