#!/bin/bash
# Regenerates ../espeak-ng-data: the compiled English eSpeak NG data that the Sinsy WebAssembly module preloads.
# Run it only when the vendored eSpeak NG (../espeak-ng) moves to another version; the result is committed so that a
# normal build needs only emcc (openspec/changes/sinsy-languages/design.md, Decisions 1 and 2).
#
# The vendored copy holds only the C sources, so this fetches the same eSpeak NG release (dictionary and phoneme
# sources included) at a fixed commit and builds it natively.
#
# usage: src/sinsy/scripts/build-espeak-data.sh [WORK_DIR]     (default: a new temporary directory)
# needs: gcc, autoconf, automake, libtool, make, git
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../espeak-ng-data"
WORK="${1:-$(mktemp -d)}"; mkdir -p "$WORK"
ESPEAK="$WORK/espeak-ng"

# Must match ../espeak-ng/SOURCE.md.
ESPEAK_URL="https://github.com/espeak-ng/espeak-ng"
ESPEAK_COMMIT="4870adfa25b1a32b4361592f1be8a40337c58d6c" # tag 1.52.0

rm -rf "$ESPEAK" && git init -q "$ESPEAK"
git -C "$ESPEAK" fetch -q --depth 1 "$ESPEAK_URL" "$ESPEAK_COMMIT"
git -C "$ESPEAK" checkout -q FETCH_HEAD

# A native build, only to compile the phoneme data and the English dictionary.
(cd "$ESPEAK" && ./autogen.sh && ./configure --without-pcaudiolib --without-sonic --without-mbrola --without-async \
   --without-speechplayer && make src/espeak-ng && make espeak-ng-data/phontab espeak-ng-data/en_dict) \
   > "$WORK/native.log" 2>&1 || { tail -20 "$WORK/native.log"; exit 1; }

# Only what English singing reads: phoneme tables, intonation, the English dictionary and the English language file.
# Voice variants and MBROLA voices are left out (the "en" voice sings the same without them).
rm -rf "$OUT" && mkdir -p "$OUT/lang/gmw"
(cd "$ESPEAK/espeak-ng-data" && cp -r phondata phonindex phontab intonations en_dict "$OUT/")
cp "$ESPEAK/espeak-ng-data/lang/gmw/en" "$OUT/lang/gmw/"
{
  echo "Built by src/sinsy/scripts/build-espeak-data.sh"
  echo "eSpeak NG source: $ESPEAK_URL at $ESPEAK_COMMIT (tag 1.52.0)"
} > "$OUT/SOURCE.txt"
du -sh "$OUT"
