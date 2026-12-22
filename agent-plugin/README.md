# MusicXML Singer

Turn a MusicXML choir score into one synthesized voice per part, right in your browser.

This plugin holds one skill, `singing-synthesis`, that teaches an AI assistant to use MusicXML Singer (https://vehpus.github.io/singing-synthesis/):
a free web app that sings every part of a MusicXML choir score with its own synthetic voice, so a singer can learn
their line before rehearsal, in American English or, with the Sinsy voice, in 119 languages with their own sounds.

## Install

In Claude Code, add this repository as a marketplace and install the plugin from it:

```
/plugin marketplace add VehpuS/singing-synthesis
/plugin install musicxml-singer@vehpus
```

Any other assistant that reads Agent Skills can use `skills/singing-synthesis/SKILL.md` directly.

## What the plugin does

It adds instructions only. It runs no code, starts no server, asks for no credentials and sends nothing anywhere.
The assistant uses the app in a browser tab, where the score stays: the app has no server of its own.

## Privacy

Scores, audio and settings stay in the browser and are never uploaded. The site is static and served by GitHub Pages, which keeps its own server logs. See https://vehpus.github.io/singing-synthesis/privacy.md.

## License

GNU GPL v3.0: https://github.com/VehpuS/singing-synthesis/blob/main/LICENSE. Source: https://github.com/VehpuS/singing-synthesis.
