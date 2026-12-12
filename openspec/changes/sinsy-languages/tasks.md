# Tasks

All commands run in `musicxml-singer-with-oddvoices` unless a path says otherwise. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint.

## 1. Approval

- [ ] 1.1 The user compares `english-satb-sinsy-today.wav` with `english-satb-sinsy-new.wav` (and the six other languages' samples) and approves moving Sinsy onto eSpeak NG 1.52; record it in `design.md`
- [ ] 1.2 The user picks how a score gets its lyrics language (design Decision 3); record the choice and any change in `design.md`

## 2. Engine on eSpeak NG 1.52

- [x] 2.1 Vendor eSpeak NG 1.52.0's `src/libespeak-ng`, `src/include`, `src/ucd-tools/src` and COPYING under `src/sinsy/espeak-ng/`; port `ecantorix.c`, `tn_fnds.c` and `carray.c` into `src/sinsy/cpp/singer/` onto the upstream hooks, with the pulse-search fix; the Makefile builds from them; English data rebuilt by `build-espeak-data.sh` from 1.52; the smoke test passes unchanged
  - Vendored under `src/sinsy/espeak-ng/` (2.2 MB, `SOURCE.md` names the commit). The singer is in `src/sinsy/cpp/singer/`; `ecantorix-wasm.patch` is folded into it. Sinsy-NG's CLI gets the `sinsy_ng_*` declarations from `singer/sinsy_ng.h` (`-include`); its score reader is still read from `synthesize_with_sinsy/`.
  - Two more `tn_fnds.c` fixes found on the way: `copyIn()` read `pulseLocations[-1]` at a note's start, so the same note could differ between builds (the tenor of `satb-short` differed in 443 samples between two builds); fixed, the output is now the same at `-O1` and `-O2`. The fix moves the audio by -31 to -34 dB of the signal.
  - Sizes (CI's emsdk to be confirmed in CI): `.wasm` 545 KB, `.data` 828 KB (445 KB gzipped, was 423 KB). The smoke test passes unchanged; English `satb-short` matches `english-satb-sinsy-new.wav`.
- [ ] 2.2 Node test: a short uscore in Hebrew, Spanish, Russian, Japanese, Mandarin and Vietnamese ("bạn") each sings to length, not silent, within a time limit

## 3. Language data on demand

- [ ] 3.1 Commit every other language's compiled data, gzipped, with `SOURCE.txt`; Vite serves them as assets
- [ ] 3.2 The worker fetches, unzips and writes a language's files before singing, once per session; a failed fetch reports like a failed engine download; unit tests with a fake fetch

## 4. Part input

- [ ] 4.1 `cleanSyllableForSinsy` keeps any script's letters and marks for non-English languages; English unchanged; unit tests per script
- [ ] 4.2 The uscore's `voice` line comes from the score's lyrics language
- [ ] 4.3 Melisma vowels from eSpeak's phonemes (sinsy-wasm-engine F.7)

## 5. Lyrics language

- [ ] 5.1 Guess the lyrics language when the score is read (`xml:lang`, then writing system, then English); unit tests
- [ ] 5.2 The control chosen in 1.2; regenerates only Sinsy parts on change; layout and axe scenarios in all three layouts
- [ ] 5.3 The Sinsy option's description names the number of languages

## 6. Tests and docs

- [ ] 6.1 Fast-lane scenario: a Hebrew sample score with a part on "sinsy" requests the Hebrew data once, and an English score requests none
- [ ] 6.2 Full-lane scenario: a part sung in Hebrew on real Sinsy has the score's length and sound in its first half second
- [ ] 6.3 README and CLAUDE.md: languages, the data layout, rebuilding the data

## 7. Manual checks (the user)

- [ ] 7.1 Listen to a Hebrew score sung by Sinsy in the app on a phone
