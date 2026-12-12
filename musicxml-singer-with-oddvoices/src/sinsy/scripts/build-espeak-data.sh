#!/bin/bash
# Regenerates ../espeak-ng-data: the compiled English eSpeak NG data that the Sinsy WebAssembly module preloads.
# Run it only when synthesize_with_sinsy/synthesisSoftware/libespeak-NG changes; the result is committed so that a
# normal build needs only emcc (openspec/changes/sinsy-wasm-engine/design.md, Decision 3).
#
# usage: src/sinsy/scripts/build-espeak-data.sh [WORK_DIR]     (default: a new temporary directory)
# needs: gcc, autoconf, automake, libtool, make, git
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../../.." && pwd)"
ESPEAK_SRC="$REPO/synthesize_with_sinsy/synthesisSoftware/libespeak-NG"
OUT="$HERE/../espeak-ng-data"
WORK="${1:-$(mktemp -d)}"; mkdir -p "$WORK"
ESPEAK="$WORK/espeak"

# The repo's copy of the eSpeak NG fork lacks phoneme sound sources (phsource/ustop, ufric, x, h, vocw and every *.wav,
# dropped by the root .gitignore). They come from the project that copy was taken from, at a fixed commit.
RTSS_URL="https://github.com/mathigatti/RealTimeSingingSynthesizer"
RTSS_COMMIT="9e543b34793fbc49b589b59a2f17f915d656ad94"

rm -rf "$ESPEAK" && cp -r "$ESPEAK_SRC" "$ESPEAK"
git init -q "$WORK/rtss"
git -C "$WORK/rtss" fetch -q --depth 1 "$RTSS_URL" "$RTSS_COMMIT"
git -C "$WORK/rtss" checkout -q FETCH_HEAD
cp -r --update=none "$WORK/rtss/synthesisSoftware/libespeak-NG/phsource/." "$ESPEAK/phsource/"

# A native build of the fork, only to compile the phoneme data and the English dictionary.
(cd "$ESPEAK" && ./autogen.sh && ./configure --without-pcaudiolib --without-sonic --without-mbrola --without-async \
   && make src/espeak-ng && make espeak-ng-data/phontab espeak-ng-data/en_dict) > "$WORK/native.log" 2>&1 \
   || { tail -20 "$WORK/native.log"; exit 1; }

# Only what English singing reads: phoneme tables, intonation, the English dictionary and the English language file.
# Voice variants and MBROLA voices are left out (the "en" voice sings the same without them).
rm -rf "$OUT" && mkdir -p "$OUT/lang/gmw"
(cd "$ESPEAK/espeak-ng-data" && cp -r phondata phonindex phontab intonations en_dict "$OUT/")
cp "$ESPEAK/espeak-ng-data/lang/gmw/en" "$OUT/lang/gmw/"
{
  echo "Built by src/sinsy/scripts/build-espeak-data.sh"
  echo "eSpeak NG source: synthesize_with_sinsy/synthesisSoftware/libespeak-NG at $(git -C "$REPO" log -1 --format=%h -- synthesize_with_sinsy/synthesisSoftware/libespeak-NG)"
  echo "Phoneme sound sources: $RTSS_URL at $RTSS_COMMIT"
} > "$OUT/SOURCE.txt"
du -sh "$OUT"
