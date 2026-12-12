# eSpeak NG 1.52.0, vendored

The C sources of [eSpeak NG](https://github.com/espeak-ng/espeak-ng) at tag 1.52.0 (commit
4870adfa25b1a32b4361592f1be8a40337c58d6c), copied unchanged: `src/libespeak-ng`, `src/include`, `src/ucd-tools/src`,
and the licence files (`COPYING`, GPL v3; `src/ucd-tools/COPYING`, `src/ucd-tools/COPYING.UCD`).

`src/sinsy/cpp/Makefile` compiles them to WebAssembly with Sinsy-NG's singer (`src/sinsy/cpp/singer/`), which sings
through eSpeak's own output hooks (`espeak_ng_SetOutputHooks`, `espeak_ng_SetConstF0`). The compiled data the module
reads is in `src/sinsy/espeak-ng-data/`, built from the same commit by `src/sinsy/scripts/build-espeak-data.sh`.

To move to another release: replace these folders with that release's, update the commit here and in the script, run
the script, then `npm run test:sinsy-smoke`.
