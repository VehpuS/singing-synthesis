#!/bin/bash
# Regenerates the compiled eSpeak NG data the Sinsy WebAssembly module sings from:
#   ../espeak-ng-data   preloaded with the module: phoneme tables, intonation, every language file, English dictionary
#   ../espeak-ng-dicts  every other language's dictionary, gzipped, fetched by the worker when a part needs it
#   ../languages.json   each language the module can sing: its voice name, its name and the dictionary it reads
# Run it only when the vendored eSpeak NG (../espeak-ng) moves to another version; the result is committed so that a
# normal build needs only emcc (openspec/changes/sinsy-languages/design.md, Decisions 1 and 2).
#
# The vendored copy holds only the C sources, so this fetches the same eSpeak NG release (dictionary and phoneme
# sources included) at a fixed commit and builds it natively.
#
# usage: src/sinsy/scripts/build-espeak-data.sh [WORK_DIR]     (default: a new temporary directory)
# needs: gcc, autoconf, automake, libtool, make, git, gzip, node
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../espeak-ng-data"
DICTS="$HERE/../espeak-ng-dicts"
LANGUAGES="$HERE/../languages.json"
WORK="${1:-$(mktemp -d)}"; mkdir -p "$WORK"
ESPEAK="$WORK/espeak-ng"

# Must match ../espeak-ng/SOURCE.md.
ESPEAK_URL="https://github.com/espeak-ng/espeak-ng"
ESPEAK_COMMIT="4870adfa25b1a32b4361592f1be8a40337c58d6c" # tag 1.52.0

rm -rf "$ESPEAK" && git init -q "$ESPEAK"
git -C "$ESPEAK" fetch -q --depth 1 "$ESPEAK_URL" "$ESPEAK_COMMIT"
git -C "$ESPEAK" checkout -q FETCH_HEAD
# Hebrew: a vowel point or mark that no rule of a letter takes (bet with dagesh and holam, or shin's dot after its
# vowel) makes eSpeak spell the word out, letter names and "Hebrew" included. he_rules-points.txt reads such a point as
# its vowel, or as nothing (sinsy-languages L.6); it goes before the Latin-letter groups of he_rules.
node - "$ESPEAK/dictsource/he_rules" "$HERE/he_rules-points.txt" <<'NODE'
const fs = require("fs");
const [rules, points] = process.argv.slice(2);
const text = fs.readFileSync(rules, "utf8");
const at = text.indexOf("\n.group a\n");
if (at < 0) throw new Error("he_rules: no .group a");
fs.writeFileSync(rules, text.slice(0, at + 1) + fs.readFileSync(points, "utf8") + text.slice(at + 1));
NODE

# A native build, only to compile the phoneme data and every language's dictionary.
(cd "$ESPEAK" && ./autogen.sh && ./configure --without-pcaudiolib --without-sonic --without-mbrola --without-async \
   --without-speechplayer && make src/espeak-ng && make espeak-ng-data/phontab && make dictionaries) \
   > "$WORK/native.log" 2>&1 || { tail -20 "$WORK/native.log"; exit 1; }
DATA="$ESPEAK/espeak-ng-data"

# Preloaded: phoneme tables, intonation, every language file (15 KB in all) and the English dictionary.
# Voice variants and MBROLA voices are left out (a language sings the same without them).
rm -rf "$OUT" && mkdir -p "$OUT"
(cd "$DATA" && cp -r phondata phonindex phontab intonations en_dict lang "$OUT/")

# Every other dictionary, gzipped without a name or time stamp so a rebuild gives the same bytes.
rm -rf "$DICTS" && mkdir -p "$DICTS"
for dict in "$DATA"/*_dict; do
  name="$(basename "$dict")"
  [ "$name" = en_dict ] && continue
  gzip -9 -n -c "$dict" > "$DICTS/$name.gz"
done

# The languages, from the language files: eSpeak reads the dictionary a "dictionary" line names, or else the one
# named by the first "language" line up to its first hyphen (voices.c, LoadVoice).
node - "$OUT/lang" "$LANGUAGES" <<'NODE'
const fs = require("fs");
const path = require("path");
const [langDir, outFile] = process.argv.slice(2);
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const languages = {};
for (const file of files(langDir)) {
    const lines = fs.readFileSync(file, "utf8").split("\n").map((l) => l.trim());
    const value = (key) => lines.find((l) => l.startsWith(key + " "))?.slice(key.length + 1).trim();
    const language = value("language")?.split(/\s+/)[0];
    languages[path.basename(file)] = {
        name: value("name") ?? path.basename(file),
        language,
        dictionary: value("dictionary")?.split(/\s+/)[0] ?? language.split("-")[0],
    };
}
const sorted = Object.fromEntries(Object.entries(languages).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(outFile, JSON.stringify(sorted, null, 4) + "\n");
NODE

{
  echo "Built by src/sinsy/scripts/build-espeak-data.sh"
  echo "eSpeak NG source: $ESPEAK_URL at $ESPEAK_COMMIT (tag 1.52.0)"
  echo "The other languages' dictionaries are in ../espeak-ng-dicts, gzipped."
} > "$OUT/SOURCE.txt"
du -sh "$OUT" "$DICTS"
