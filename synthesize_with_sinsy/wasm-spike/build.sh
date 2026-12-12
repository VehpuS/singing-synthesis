#!/bin/bash
# Feasibility spike: compiles Sinsy-NG and its modified espeak-ng to WebAssembly, unchanged except for
# ecantorix-wasm.patch. See ../WASM_FEASIBILITY.md. Not wired into the web app.
#
# usage: ./build.sh [WORK_DIR]          (default WORK_DIR: ./work, which is git-ignored)
# needs: emcc/em++ on PATH, gcc, autoconf, automake, libtool, make, git
# output: WORK_DIR/out/sinsy_node.{js,wasm,data} (Node, for run-node.cjs) and sinsy_web.{js,wasm,data} (web + worker)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="$HERE/../synthesisSoftware"
WORK="$(mkdir -p "${1:-$HERE/work}" && cd "${1:-$HERE/work}" && pwd)"
ESPEAK="$WORK/espeak"; SINSY="$SRC/Sinsy-NG-0.0.1"; OBJ="$WORK/obj"; OUT="$WORK/out"
mkdir -p "$OBJ" "$OUT"

# 1. A writable copy of the espeak-ng fork, patched for WASM (bounded per-note buffer, reset between songs).
if [ ! -d "$ESPEAK" ]; then
  cp -r "$SRC/libespeak-NG" "$ESPEAK"
  patch -d "$ESPEAK" -p1 < "$HERE/ecantorix-wasm.patch"
fi

# 2. The phoneme sound files that the repo's .gitignore dropped (ustop/, ufric/, x/, h/, vocw/ and *.wav),
#    taken from the project this copy came from. Needed only to compile espeak-ng-data.
if [ ! -d "$ESPEAK/phsource/ustop" ]; then
  git clone --depth 1 https://github.com/mathigatti/RealTimeSingingSynthesizer "$WORK/rtss"
  cp -r --update=none "$WORK/rtss/synthesisSoftware/libespeak-NG/phsource/." "$ESPEAK/phsource/"
fi

# 3. A native build of the fork, only to compile the phoneme data and the English dictionary.
if [ ! -f "$ESPEAK/espeak-ng-data/phondata" ]; then
  (cd "$ESPEAK" && ./autogen.sh && ./configure --without-pcaudiolib --without-sonic --without-mbrola --without-async \
     && make src/espeak-ng && make espeak-ng-data/phontab espeak-ng-data/en_dict) > "$WORK/native.log" 2>&1
fi
DATA="$WORK/data/espeak-ng-data"
rm -rf "$WORK/data" && mkdir -p "$DATA"
(cd "$ESPEAK/espeak-ng-data" && cp -r phondata phonindex phontab intonations en_dict lang voices "$DATA/")

# 4. Compile to WebAssembly. Async, MBROLA, sonic and audio output are off: no threads, no devices.
CFLAGS="-O2 -DHAVE_CONFIG_H -I$ESPEAK -I$ESPEAK/src/include -I$ESPEAK/src/include/compat -I$ESPEAK/src/ucd-tools/src/include
  -D_BSD_SOURCE -D_DEFAULT_SOURCE -D_POSIX_C_SOURCE=200112L -DLIBESPEAK_NG_EXPORT -DINCLUDE_KLATT
  -DPATH_ESPEAK_DATA=\"/espeak-ng-data\" -Wno-everything"
for f in "$ESPEAK"/src/ucd-tools/src/{case,categories,ctype,proplist,scripts,tostring}.c \
         "$ESPEAK"/src/libespeak-ng/{carray,compiledata,compiledict,compilembrola,dictionary,ecantorix,encoding,error,espeak_api,ieee80,intonation,klatt,mnemonics,numbers,phoneme,phonemelist,readclause,setlengths,spect,speech,ssml,synth_mbrola,synthdata,synthesize,tn_fnds,tr_languages,translate,voices,wavegen}.c; do
  emcc $CFLAGS -c "$f" -o "$OBJ/espeak_$(basename "$f" .c).o"
done
INCLUDES="-I$HERE -I$ESPEAK/src/include -I$SINSY/include -I$SINSY/lib"
for d in util score japanese converter temporary xml shm_ringbuffer label hts_engine_API; do INCLUDES="$INCLUDES -I$SINSY/lib/$d"; done
for f in $(grep -o 'lib/[^ ]*\.cpp' "$SINSY/CMakeLists.txt"); do
  em++ -O2 -std=gnu++11 -Wno-everything $INCLUDES -c "$SINSY/$f" -o "$OBJ/sinsy_lib_$(basename "$f" .cpp).o"
done
# The CLI's main() becomes a library function; sndfile.h and samplerate.h here are tiny stand-ins.
em++ -O2 -std=gnu++11 -Wno-everything -Dmain=sinsy_cli_main $INCLUDES -c "$SINSY/bin/sinsy.cpp" -o "$OBJ/sinsy_cli.o"
em++ -O2 -c "$HERE/wasm_entry.cpp" -o "$OBJ/entry.o"

LINK=(-O2 -s MODULARIZE=1 -s ALLOW_MEMORY_GROWTH=1 -s EXPORTED_FUNCTIONS='["_sinsy_sing","_sinsy_sing_uscore"]'
      -s EXPORTED_RUNTIME_METHODS='["FS","ccall"]' --preload-file "$WORK/data/espeak-ng-data@/espeak-ng-data")
em++ "$OBJ"/*.o -o "$OUT/sinsy_node.js" -s ENVIRONMENT=node "${LINK[@]}"
em++ "$OBJ"/*.o -o "$OUT/sinsy_web.mjs" -s ENVIRONMENT=web,worker -s EXPORT_ES6=1 "${LINK[@]}"
ls -l "$OUT"
