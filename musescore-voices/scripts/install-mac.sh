#!/bin/bash
# Installs Score Singer in MuseScore Studio 4.7 or later on this Mac, for this user. It adds two things and changes
# nothing of MuseScore's or of any other sounds. Run it from the folder it came in:  bash install-mac.sh
# To take it off again:                                                              bash install-mac.sh --remove
set -euo pipefail

plugin="$HOME/Library/Audio/Plug-Ins/VST3/Score Singer.vst3"
addon="$HOME/Documents/MuseScore4/Plugins/score-singer"

if pgrep -xq mscore; then
    echo "Quit MuseScore first, then run this again. MuseScore only finds new sounds as it starts." >&2
    exit 1
fi

# These paths are this script's own and written out in full. The last two are from the first version, which started
# MuseScore with a sound library of its own.
rm -rf "$HOME/Library/Audio/Plug-Ins/VST3/Score Singer.vst3"
rm -rf "$HOME/Documents/MuseScore4/Plugins/score-singer"
rm -rf "$HOME/Library/Application Support/MuseScore singing voices"
rm -rf "$HOME/Applications/MuseScore with singing voices.app"
if [ "${1:-}" = "--remove" ]; then
    echo "Score Singer is gone. MuseScore and your other sounds are as they were."
    exit 0
fi

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ ! -d "$here/Score Singer.vst3" ]; then
    echo "Score Singer.vst3 isn't beside this script. Run it from the folder it came in." >&2
    exit 1
fi

mkdir -p "$(dirname "$plugin")" "$addon"
cp -R "$here/Score Singer.vst3" "$plugin"
cp "$here/score-singer/score-singer.qml" "$addon/"
# A download doesn't keep which files are programs.
chmod +x "$plugin/Contents/MacOS/Score Singer" "$plugin/Contents/Resources/singer"
# The files aren't signed by a registered developer, so macOS won't load them while they are marked as downloaded.
xattr -dr com.apple.quarantine "$plugin" "$addon" 2>/dev/null || true

cat <<'NEXT'
Score Singer is installed. In MuseScore:
1. Once: Home, Plugins, Score Singer, Enable.
2. In the mixer, choose VST3, Score Singer as a part's sound.
3. Each time you open a score: Plugins, Score Singer. Then it sings your changes without saving.
NEXT
