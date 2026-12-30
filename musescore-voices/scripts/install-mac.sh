#!/bin/bash
# Installs Score Singer in MuseScore Studio 4.7 or later on this Mac, for this user: four voices, and an add-on that
# hands them the open score. It has MuseScore start the add-on with each score, and changes nothing else of MuseScore's
# or of any other sounds. Run it from the folder it came in:  bash install-mac.sh
# To take it off again:                                       bash install-mac.sh --remove
set -euo pipefail

voices="$HOME/Library/Audio/Plug-Ins/VST3/Score Singer"
addon="$HOME/Documents/MuseScore4/Plugins/score-singer"
settings="$HOME/Library/Application Support/MuseScore/MuseScore4"
start="$settings/extensions/score-singer-start"

if pgrep -xq mscore; then
    echo "Quit MuseScore first, then run this again. MuseScore only finds new sounds as it starts." >&2
    exit 1
fi

# In MuseScore's list of when each add-on runs, sets this one's three entries ("on"), or takes them out ("off"): two
# that start with each score, and the panel for the lyrics' languages, which opens when it is chosen.
start_by_itself() {
    osascript -l JavaScript - "$settings/extensions/config.json" "$1" <<'SCRIPT'
ObjC.import("Foundation");
function run([path, setting]) {
    const execPoints = {
        "action://extensions/score-singer-start": "onpost_project_opened",
        "musescore://extensions/v1/score-singer/score-singer.qml": "onpost_project_opened",
        "musescore://extensions/v1/score-singer/languages.qml": "manually",
    };
    const text = ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError(path, $.NSUTF8StringEncoding, null));
    if (!text && setting === "off") return;
    const list = (text ? JSON.parse(text) : []).filter(({ uri }) => !(uri in execPoints));
    if (setting === "on") {
        for (const uri in execPoints) list.push({ uri, actions: [{ code: "main", exec_point: execPoints[uri] }] });
    }
    const json = $(JSON.stringify(list, null, 2));
    if (!json.writeToFileAtomicallyEncodingError(path, true, $.NSUTF8StringEncoding, null)) throw new Error("not written");
}
SCRIPT
}

# These paths are this script's own and written out in full. The last three are from earlier versions.
rm -rf "$HOME/Library/Audio/Plug-Ins/VST3/Score Singer"
rm -rf "$HOME/Documents/MuseScore4/Plugins/score-singer"
rm -rf "$HOME/Library/Application Support/MuseScore/MuseScore4/extensions/score-singer-start"
rm -rf "$HOME/Library/Audio/Plug-Ins/VST3/Score Singer.vst3"
rm -rf "$HOME/Library/Application Support/MuseScore singing voices"
rm -rf "$HOME/Applications/MuseScore with singing voices.app"
if [ "${1:-}" = "--remove" ]; then
    start_by_itself off
    echo "Score Singer is gone. MuseScore and your other sounds are as they were."
    exit 0
fi

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ ! -d "$here/Score Singer/shared" ]; then
    echo "The folder \"Score Singer\" isn't beside this script. Run it from the folder it came in." >&2
    exit 1
fi

mkdir -p "$(dirname "$voices")" "$addon" "$start"
cp -R "$here/Score Singer" "$voices"
cp "$here/score-singer/"* "$addon/"
cp "$here/score-singer-start/"* "$start/"
# A download doesn't keep which files are programs.
chmod +x "$voices/shared/singer" "$voices"/*.vst3/Contents/MacOS/*
# The files aren't signed by a registered developer, so macOS won't load them while they are marked as downloaded.
xattr -dr com.apple.quarantine "$voices" "$addon" "$start" 2>/dev/null || true

echo "Score Singer is installed. In MuseScore's mixer, choose a part's sound: VST3, Score Singer, then a voice."
# Without config.json, MuseScore still has to bring over the list of an older version, which a new file would stop.
if { [ ! -e "$settings/extensions/config.json" ] && [ -e "$settings/plugins/plugins.json" ]; } || ! start_by_itself on; then
    echo "It could not be set to follow your changes by itself. Each time you open a score, choose Plugins, Score Singer."
fi
