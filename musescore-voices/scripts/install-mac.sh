#!/bin/bash
# Installs the singing voices for MuseScore Studio 4.7 or later on this Mac, for this user, without touching MuseScore
# or Muse Sounds. Run it from the folder it came in:  bash install-mac.sh
# To take the voices off again:                       bash install-mac.sh --remove
set -euo pipefail

voices="$HOME/Library/Application Support/MuseScore singing voices"
app="$HOME/Applications/MuseScore with singing voices.app"

if [ "${1:-}" = "--remove" ]; then
    # Both paths are this script's own and written out in full above.
    rm -rf "$HOME/Library/Application Support/MuseScore singing voices"
    rm -rf "$HOME/Applications/MuseScore with singing voices.app"
    echo "The singing voices are gone. MuseScore and Muse Sounds are as they were."
    exit 0
fi

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ ! -f "$here/libScoreSingerVoices.dylib" ]; then
    echo "libScoreSingerVoices.dylib isn't beside this script. Run it from the folder it came in." >&2
    exit 1
fi

mkdir -p "$voices" "$HOME/Applications"
cp -R "$here/." "$voices/"
# The files aren't signed by a registered developer, so macOS won't load them while they are marked as downloaded.
xattr -dr com.apple.quarantine "$voices" 2>/dev/null || true
chmod +x "$voices/singer"
# The library's name before it was added to Muse Sounds instead of taking its place.
rm -f "$HOME/Library/Application Support/MuseScore singing voices/libMuseSamplerCoreLib.dylib"

# MuseScore loads one sound library. This app starts it with this one, which loads Muse Sounds' own too, and MuseScore's
# own icon still starts it with Muse Sounds alone.
osacompile -o "$app" - <<'SCRIPT'
set library to (POSIX path of (path to home folder)) & "Library/Application Support/MuseScore singing voices/libScoreSingerVoices.dylib"
if (do shell script "pgrep -xq mscore && echo yes || echo no") is "yes" then
    display dialog "Quit MuseScore first, then open this again. MuseScore only picks its sounds as it starts." buttons {"OK"} default button 1
else
    set soundsFrom to " --env MUSESAMPLER_PATH=" & quoted form of library
    try
        do shell script "open -b org.musescore.MuseScore" & soundsFrom
    on error
        do shell script "open -a 'MuseScore 4'" & soundsFrom
    end try
end if
SCRIPT

echo "Done. Open \"MuseScore with singing voices\" in the Applications folder of your home folder."
