# eSpeak NG 1.52.0, vendored

The C sources of [eSpeak NG](https://github.com/espeak-ng/espeak-ng) at tag 1.52.0 (commit
4870adfa25b1a32b4361592f1be8a40337c58d6c), copied unchanged but for the local changes below: `src/libespeak-ng`, `src/include`, `src/ucd-tools/src`,
and the licence files (`COPYING`, GPL v3; `src/ucd-tools/COPYING`, `src/ucd-tools/COPYING.UCD`).

`src/sinsy/cpp/Makefile` compiles them to WebAssembly with Sinsy-NG's singer (`src/sinsy/cpp/singer/`), which sings
through eSpeak's own output hooks (`espeak_ng_SetOutputHooks`, `espeak_ng_SetConstF0`). The compiled data the module
reads is in `src/sinsy/espeak-ng-data/`, built from the same commit by `src/sinsy/scripts/build-espeak-data.sh`.

## Local changes

- `src/libespeak-ng/wavegen.c`, `Wavegen()`: the loop that adds the main harmonics with a positive sign stops at
  `maxh`. `h_switch_sign` is set from the pitch at the start of a frame only, so once the pitch rises it can be above
  `maxh`, and the loop then added harmonics that the frame never set, left over from a lower pitch. Their sum overflowed
  `total`, and voiced consonants such as "b" turned high notes into noise (openspec/changes/sinsy-languages, L.12).
  Upstream master has the same loop. Keep this change when moving to another release unless it is fixed there.
- `src/libespeak-ng/wavegen.c`, `PeaksToHarmspect()`: while a constant pitch is set (`espeak_ng_SetConstF0`, which
  only the singer uses), when the first formant (peak 1) lies below the pitch, it and the peak below it
  (peak 0) are centred on the pitch, as a soprano raises the first formant to the note. Otherwise no harmonic falls inside them, and on high notes "u", "i" and a final "m" were
  sung 13 to 25 dB under "a" (openspec/changes/sinsy-languages, L.11). Notes up to G3 are byte-identical. This is a singing change, not a bug fix: keep
  it when moving to another release.

To move to another release: replace these folders with that release's, update the commit here and in the script, run
the script, then `npm run test:sinsy-smoke`.
