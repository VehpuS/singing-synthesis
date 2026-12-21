---
name: singing-synthesis
description: >-
  Use MusicXML Singer (https://vehpus.github.io/singing-synthesis/) to hear the parts of a MusicXML choir score sung by synthetic voices, or to get one
  WAV file per part for rehearsal. Use this skill whenever someone wants to learn or practise their line in a choir
  piece, hear a MusicXML or .musicxml file sung, make rehearsal tracks per voice part (soprano, alto, tenor, bass),
  or hear lyrics sung in a language other than English, even if they don't name the app.
license: GPL-3.0
metadata:
  version: "1.0.0"
  homepage: https://vehpus.github.io/singing-synthesis/
  source: https://github.com/VehpuS/singing-synthesis
---

# MusicXML Singer

MusicXML Singer sings every part of a MusicXML choir score with its own synthetic voice, so a singer can hear their line before rehearsal. Everything runs in the browser: the singing engines are compiled to WebAssembly and run in web workers, and the score is never sent to a server. The voices are meant for learning notes and words, not for a finished recording.

It is a static web app: there is no server, account or API, so you use it in a browser tab like a person would, and
nothing the user gives it leaves their browser. That also means you can't call it from a script; if the user needs
files, the app's downloads are the way to get them.

## When it fits

- A singer wants to hear their part before rehearsal, or practise along with the other parts.
- Someone has a MusicXML score (exported from MuseScore, Finale, Sibelius, Dorico and similar) and wants it sung.
- The lyrics are in a language other than English: the Sinsy voice sings 119 languages.

It doesn't fit when the score is a PDF or an image (it reads MusicXML only), or when the user wants a polished
recording: the voices are synthetic and sound robotic.

## Using it in a browser

1. Open https://vehpus.github.io/singing-synthesis/.
2. Choose "Upload MusicXML", drop a score on the page, or choose "Try a sample score" or "Try a language demo".
3. Wait while each part is sung; each part's card shows its progress.
4. Pick a part's voice with its Voice control. Choose Sinsy for lyrics that aren't English.
5. For Sinsy parts, use "Change lyrics language" for the whole score, or "Lyrics language" in a part's menu.
6. Press Play to hear the parts together; mute, solo or turn down a part with its controls.
7. Save a part with "Download audio (.wav)" in its menu.

Each part is sung on its own, so a part's card shows its own progress and errors. Changing a part's voice or language
sings only that part again. The parts play in sync with the score, so muting or soloing a part is the quickest way to
let the user hear their line against the rest.

Choose the voice by the lyrics: OddVoices (air, cicada, quake) sings American English; Sinsy (sinsy) sings 119 languages, chosen for the whole score, a part or a single word.
Sinsy guesses the language from the score; if it guessed wrong, change it for the score or for one part.

## Limits

- There is no server, account or API: everything happens in the browser tab.
- It reads uncompressed MusicXML only; compressed .mxl files and PDFs or images of sheet music aren't read.
- The voices are synthetic and sound robotic; they are for learning, not for a recording.
- OddVoices sings American English only; other languages need the Sinsy voice.

## More

- [About the app](https://vehpus.github.io/singing-synthesis/about.md), [step by step](https://vehpus.github.io/singing-synthesis/use.md), [for agents](https://vehpus.github.io/singing-synthesis/agents.md)
- [Source code](https://github.com/VehpuS/singing-synthesis) (GNU GPL v3.0)
