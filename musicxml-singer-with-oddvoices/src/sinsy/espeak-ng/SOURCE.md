# eSpeak NG 1.52.0, vendored

The C sources of [eSpeak NG](https://github.com/espeak-ng/espeak-ng) at tag 1.52.0 (commit
4870adfa25b1a32b4361592f1be8a40337c58d6c), copied unchanged but for the local change below: `src/libespeak-ng`, `src/include`, `src/ucd-tools/src`,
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

To move to another release: replace these folders with that release's, update the commit here and in the script, run
the script, then `npm run test:sinsy-smoke`.
