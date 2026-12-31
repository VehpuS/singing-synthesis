# About Score Singer

Turn a choir score into one synthesized voice per part, right in your browser.

Score Singer sings every part of a choir score with its own synthetic voice, so a singer can hear their line before rehearsal. It opens MusicXML scores (.musicxml, .xml or .mxl), and songs from the singing editors UTAU (.ust) and OpenUtau (.ustx).

Everything runs in the browser: the singing engines are compiled to WebAssembly and run in web workers, and the score is never sent to a server.

The voices are meant for learning notes and words, not for a finished recording.

Score Singer was formerly called MusicXML Singer.

## Features

- Reads a MusicXML score (.musicxml, .xml or compressed .mxl) chosen from the device or dropped on the page.
- Opens songs from the singing editors UTAU (.ust) and OpenUtau (.ustx) the same way: OddVoices or Sinsy sings their notes and words, without pitch bends, vibrato or other expressions.
- Sings each part with its own voice: OddVoices (air, cicada or quake) or Sinsy. Every voice sings every language, and the app never changes a part's voice because of its lyrics.
- Sings lyrics in 119 languages, guessed from the score and changeable for the whole song, for some bars, or for a word, in every part or in one.
- Plays all parts together in sync with the score, with mute, solo and volume for each part.
- Downloads each part's audio as a WAV file, and its synthesis input as JSON.
- Works on phones, tablets and computers, in portrait and landscape, with a keyboard and a screen reader.

## Engines

- [OddVoices](https://gitlab.com/oddvoices/oddvoices): every language Sinsy knows, with the nearest American English sounds; three sampled voices. Voice control values: air, cicada, quake.
- [Sinsy](https://github.com/740291272/Sinsy-NG): 119 languages with their own sounds; more robotic, and a small download fetched only when a part uses it. Voice control values: sinsy.

## Limits

- There is no server, account or API: everything happens in the browser tab.
- It reads MusicXML (.musicxml, .xml or .mxl) and songs from UTAU (.ust) and OpenUtau (.ustx); PDFs or images of sheet music aren't read.
- The voices are synthetic and sound robotic; they are for learning, not for a recording.
- OddVoices sings other languages with the nearest American English sounds, so some words come out approximate.

## Privacy

Scores, audio and settings stay in the browser and are never uploaded. The site is static and served by GitHub Pages, which keeps its own server logs.

## Requirements

A recent browser with JavaScript, WebAssembly, Web Workers and Web Audio.

## Source and license

[VehpuS/singing-synthesis](https://github.com/VehpuS/singing-synthesis) on GitHub, under the [GNU GPL v3.0](https://github.com/VehpuS/singing-synthesis/blob/main/LICENSE).
