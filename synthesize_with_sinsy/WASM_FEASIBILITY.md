# Can Sinsy run in the browser as WebAssembly?

**Verdict: feasible, with caveats.** Sinsy-NG and its modified espeak-ng compile to WebAssembly with Emscripten almost unchanged, sing the app's own SATB sample one part at a time, and the whole engine is about 0.65 MB gzipped, against 59 to 94 MB for each oddvoices voice. The caveats are about sound and scope, not about getting it to build: it is a formant (espeak-style) voice, this espeak-ng version has no Hebrew, and it needs one small C patch and a few integration rules, listed below.

Spike date: 2026-12-12. Everything below was measured with the spike in [`wasm-spike/`](wasm-spike/), run under Node. It was not run in a browser.

## What is in the repo

"Sinsy" here is **Sinsy-NG** (`synthesisSoftware/Sinsy-NG-0.0.1`), not the HMM Sinsy from sinsy.jp. It keeps Sinsy's MusicXML reader and score model (C++11, BSD) and replaces the HMM/HTS voice with a *formant* singer:

- `bin/sinsy.cpp` (the `sinsyNG` CLI) reads MusicXML with Sinsy's own XML parser, or a plain-text "uscore" (`note`/`rest` lines), and feeds notes to `sinsy_ng_*` functions.
- Those live in a modified **espeak-ng 1.49.3-dev** (`synthesisSoftware/libespeak-NG`, C, GPLv3): `ecantorix.c` makes espeak speak each syllable, and `tn_fnds.c` re-pitches and stretches the voiced part to the note's pitch and length (pulse-based, no FFT library).
- The CLI writes WAV with libsndfile and can resample with libsamplerate. Those are its only outside libraries.

The Python wrapper (`singing_synth.py`) shells out to that CLI. Both are a copy of [mathigatti/RealTimeSingingSynthesizer](https://github.com/mathigatti/RealTimeSingingSynthesizer)'s `synthesisSoftware`, minus the files noted under Follow-ups.

## Why it ports well

| Concern | What the code does | In WebAssembly |
|---|---|---|
| Language | C (espeak-ng) and C++11 (Sinsy) | Emscripten compiles both as is |
| Outside libraries | libsndfile, libsamplerate, only in the CLI | Two tiny headers stand in for them (WAV writer, resampler that is unused by default) |
| Model files | None. espeak-ng phoneme data plus a dictionary per language | English needs about 0.8 MB of data (0.43 MB gzipped), preloaded like oddvoices' cmudict |
| Threads | None once espeak's async mode is off (`--without-async`) | Single-threaded, runs in a web worker like oddvoices |
| Audio output | None once pcaudiolib is off; the CLI writes a WAV file | WAV bytes come back from the in-memory file system, which matches `SynthesisClient.sing()` returning WAV bytes |
| File I/O | Reads espeak data and the score from paths | Emscripten's in-memory file system |
| Licence | Sinsy BSD, espeak-ng GPLv3 | This repo is GPLv3, so the combined module fits |

## What the spike measured

Built with Emscripten 3.1.6 (Ubuntu's package), `-O2`, run under Node 22.

| | Result |
|---|---|
| Build | Clean. No source changes needed to compile; `main()` becomes a library call with `-Dmain=sinsy_cli_main` |
| Size | `.wasm` 539 KB (210 KB gzipped), `.data` 825 KB (431 KB gzipped), loader JS 109 KB |
| Sample files | `testfile/e.xml` (60 s of singing) in about 90 to 120 ms; native build 65 ms |
| Match with native | Same length; waveform correlation 0.9996 to 0.9999 (small floating-point differences, not checked by ear) |
| App sample `satb-short.musicxml` | Each part split out and sung on its own: 16 s per part at tempo 120, 25 to 50 ms each |
| Memory after the patch | 16 to 20 MB of wasm heap (1,126 MB before it, see below) |
| Fresh instance per song | About 5 ms from a compiled module, with identical output every time |

## Problems found, and their fixes

1. **1 GB allocation per note.** `ecantorix.c` mallocs a 1 GiB buffer for every note and shrinks it afterwards. Linux never touches most of it, so the native CLI is fine, but WebAssembly memory only grows: the heap reached 1,126 MB, which phones will refuse. [`ecantorix-wasm.patch`](wasm-spike/ecantorix-wasm.patch) starts each note at 64 K samples and doubles as needed. The output is byte-identical to the unpatched build and the heap stays at about 16 MB.
2. **State carries over between songs.** The singer keeps module-level state (note list, song position, and espeak's own synthesis state). A second song in the same module was appended to the first. The patch resets the singer's state, but espeak's internals still change the second song's audio (correlation 0.86 with a fresh run). The reliable fix is a **fresh module instance per part**, which costs about 5 ms and also lets parts render in parallel workers.
3. **A multi-part score is sung part after part.** Sinsy's XML reader walks every `<part>` into one line of notes, so SATB comes out as S, then A, then T, then B (4 × the length). The engine has to get one part, one voice at a time, which the app already produces for oddvoices.
4. **Tempo comes only from the command line.** Tempo marks in the score are read and ignored (`addTempoMark` only logs). The engine converts note lengths with one global tempo (960 ticks per beat).

## Suggested path into the web app

1. **Feed it uscore text, not MusicXML.** The app already splits parts and voices and turns tempo changes into seconds. Generate one uscore per part from that, at a fixed tempo of 60, where 960 ticks = 1 second. That makes tempo changes free with no C change (checked: a 120 → 60 bpm change came out at exactly the expected 5.0 s). A line is `note <ticks> <lyric> <midi pitch> <accent> <staccato> <tie> <slur> <syllabic> [breath]`, `rest <ticks>`, and `voice <espeak language>`. A small entry point that reads those lines and calls the `sinsy_ng_*` functions directly would also drop Sinsy's C++ XML and score code from the module (not measured).
2. **Build it like oddvoices.** A `src/sinsy/cpp/Makefile` next to `src/oddvoices/cpp/Makefile`: the espeak sources with the patch, the two stand-in headers, `--preload-file` for the English data, `MODULARIZE` + `EXPORT_ES6`, `ENVIRONMENT=web,worker`. Commit the compiled `espeak-ng-data` subset, or restore the missing `phsource` files (see Follow-ups), so a build doesn't need the native toolchain.
3. **A second `SynthesisClient`.** A `sinsy.worker.ts` that creates a fresh instance per `sing()` call from one compiled `WebAssembly.Module`, returning the WAV bytes. Playback, mixing and the e2e fake client stay as they are.
4. **Engine choice in the UI** as an OpenSpec change (proposal, design for the three layouts, a11y), with unit tests for the uscore generator and a `@full` browser scenario.

Rough size: the engine and worker are a day or two of work; the uscore generator and the engine picker are most of the rest.

## What I couldn't check

- **How it sounds.** I can't listen. The two WAVs from the spike (the SATB sample, soprano alone and all four mixed) are attached to the task for that. Expect a robotic, speech-synthesiser voice rather than oddvoices' sampled one.
- **A real browser, and iOS Safari.** Only the Node build was run. The web build (`sinsy_web.mjs`) links, but no page loaded it.
- **Newer Emscripten.** The spike used 3.1.6; the app builds oddvoices with a current emsdk. Nothing here is version-specific, but it wasn't tried.
- **Lyrics beyond simple English.** Melismas, elisions and how espeak handles odd syllable splits weren't tested.
- **Hebrew.** This espeak-ng (1.49.3-dev) has no Hebrew; it came in later releases. Getting it means porting `ecantorix.c`, `tn_fnds.c` and the small hooks in `wavegen.c` onto a newer espeak-ng, which wasn't sized.

## Follow-ups (not done here)

- The repo's copy can't rebuild espeak's phoneme data: `.gitignore` (`**/*.wav` and some directory names) dropped `phsource/ustop`, `ufric`, `x`, `h`, `vocw` and every `*.wav`. Phoneme compilation fails with 845 errors until they're restored. `wasm-spike/build.sh` fetches them from RealTimeSingingSynthesizer.
- `Sinsy-NG-0.0.1/build/` (86 files: CMake cache, `.o` files, `libsinsy.so`, `sinsyNG`) is committed.
- `setup.sh` lines 34 to 36 use `$a` where they mean `$1`, so the library links and the data copy point at the wrong place.
- `ecantorix.c` sang a lyric that starts with a capital letter about 2.4 × louder (`max_gain` 1.2 vs 0.5), so the first word of each line was accented. Since sinsy-languages L.7 every syllable has the same gain.

## Reproducing the spike

```sh
# needs emcc/em++ on PATH, plus gcc, autoconf, automake, libtool, make, git (about a minute)
synthesize_with_sinsy/wasm-spike/build.sh
node --no-experimental-fetch synthesize_with_sinsy/wasm-spike/run-node.cjs --tempo 120 part.musicxml
node --no-experimental-fetch synthesize_with_sinsy/wasm-spike/run-node.cjs --tempo 60 --uscore song.sinsy
```

`run-node.cjs` writes `<input>.wasm.wav` next to each input. The MusicXML input must hold a single part.
