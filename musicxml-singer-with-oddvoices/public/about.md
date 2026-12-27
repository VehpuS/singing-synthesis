# About MusicXML Singer

Turn a MusicXML choir score into one synthesized voice per part, right in your browser.

MusicXML Singer sings every part of a MusicXML choir score with its own synthetic voice, so a singer can hear their line before rehearsal. It also opens songs from the singing editors UTAU (.ust) and OpenUtau (.ustx).

Everything runs in the browser: the singing engines are compiled to WebAssembly and run in web workers, and the score is never sent to a server.

The voices are meant for learning notes and words, not for a finished recording.

## Features

- Reads a MusicXML score (.musicxml, .xml or compressed .mxl) chosen from the device or dropped on the page.
- Opens songs from the singing editors UTAU (.ust) and OpenUtau (.ustx) the same way: its own voices sing their notes and words, without pitch bends, vibrato or other expressions.
- Sings each part with its own voice: OddVoices (air, cicada or quake) or Sinsy. Every voice sings every language, and the app never changes a part's voice because of its lyrics.
- Sings lyrics in 119 languages, guessed from the score and changeable for the score, a part or a word.
- Plays all parts together in sync with the score, with mute, solo and volume for each part.
- Downloads each part's audio as a WAV file, and its synthesis input as JSON.
- Works on phones, tablets and computers, in portrait and landscape, with a keyboard and a screen reader.

## Engines

- [OddVoices](https://oddvoices.org/): every language Sinsy knows, with the nearest American English sounds; three sampled voices. Voice control values: air, cicada, quake.
- [Sinsy](https://github.com/740291272/Sinsy-NG): 119 languages with their own sounds; more robotic, and a small download fetched only when a part uses it. Voice control values: sinsy.

## Limits

- There is no server, account or API: everything happens in the browser tab.
- It reads MusicXML (.musicxml, .xml or .mxl) and songs from UTAU (.ust) and OpenUtau (.ustx); PDFs or images of sheet music aren't read.
- The voices are synthetic and sound robotic; they are for learning, not for a recording.
- OddVoices sings other languages with the nearest American English sounds, so some words come out approximate.

## Better voices that pay their singers

These voices are free and made for learning. Some paid ones sound better and pay the singers whose voices they use. Anyone who can afford one is encouraged to get it, to support human artists.

- [Cantai](https://cantai.app/): sings scores in MuseScore Studio, Dorico and Sibelius. It says its singers agreed to take part, are paid for their work, and get an ongoing share of the revenue whenever their voice is used. The app's author uses it.
- [ACE Studio](https://acestudio.ai): says the singers behind its voices get royalties based on how much they are used.

## Privacy

Scores, audio and settings stay in the browser and are never uploaded. The site is static and served by GitHub Pages, which keeps its own server logs.

## Requirements

A recent browser with JavaScript, WebAssembly, Web Workers and Web Audio.

## Source and license

[VehpuS/singing-synthesis](https://github.com/VehpuS/singing-synthesis) on GitHub, under the [GNU GPL v3.0](https://github.com/VehpuS/singing-synthesis/blob/main/LICENSE).
