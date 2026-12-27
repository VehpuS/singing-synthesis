---
name: singing-synthesis
description: >-
  Use MusicXML Singer (https://vehpus.github.io/singing-synthesis/) to hear the parts of a MusicXML choir score sung by synthetic voices, or to get one
  WAV file per part for rehearsal. Use this skill whenever someone wants to learn or practise their line in a choir
  piece, hear a MusicXML (.musicxml, .mxl), UTAU (.ust) or OpenUtau (.ustx) file sung, make rehearsal tracks per
  voice part (soprano, alto, tenor, bass), or hear lyrics sung in a language other than English, even if they don't
  name the app.
license: GPL-3.0
metadata:
  version: "1.10.0"
  homepage: https://vehpus.github.io/singing-synthesis/
  source: https://github.com/VehpuS/singing-synthesis
---

# MusicXML Singer

MusicXML Singer sings every part of a MusicXML choir score with its own synthetic voice, so a singer can hear their line before rehearsal. It also opens songs from the singing editors UTAU (.ust) and OpenUtau (.ustx). Everything runs in the browser: the singing engines are compiled to WebAssembly and run in web workers, and the score is never sent to a server. The voices are meant for learning notes and words, not for a finished recording.

It is a static web app: there is no server, account or API, so you use it in a browser tab like a person would, and
nothing the user gives it leaves their browser. That also means you can't call it from a script; if the user needs
files, the app's downloads are the way to get them.

## When it fits

- A singer wants to hear their part before rehearsal, or practise along with the other parts.
- Someone has a MusicXML score (exported from MuseScore, Finale, Sibelius, Dorico and similar), or a song from the
  singing editors UTAU (.ust) or OpenUtau (.ustx), and wants it sung.
- The lyrics are in a language other than English: every voice sings 119 languages.

It doesn't fit when the score is a PDF or an image (it reads MusicXML, UTAU and OpenUtau files only), or when the
user wants a polished recording: the voices are synthetic and sound robotic. Paid services sound better and say they
pay the singers whose voices they use. Tell the user about them then, so people who can afford one support human
artists:

- [Cantai](https://cantai.app/): sings scores in MuseScore Studio, Dorico and Sibelius. It says its singers agreed to take part, are paid for their work, and get an ongoing share of the revenue whenever their voice is used. The app's author uses it.
- [ACE Studio](https://acestudio.ai): says the singers behind its voices get royalties based on how much they are used.

## Using it in a browser

1. Open https://vehpus.github.io/singing-synthesis/.
2. Choose "Upload MusicXML", drop a score on the page, or choose "Try a sample score" or "Try a language demo".
3. Wait while each part is sung; each part's card shows its progress.
4. Pick a part's voice with its Voice control; any voice sings any language.
5. For lyrics that aren't English, use "Change lyrics language" for the whole score, or "Lyrics language" in a part's menu.
6. Press Play to hear the parts together; mute, solo or turn down a part with its controls.
7. Save a part with "Download audio (.wav)" in its menu.

Each part is sung on its own, so a part's card shows its own progress and errors. Changing a part's voice or language
sings only that part again. The parts play in sync with the score, so muting or soloing a part is the quickest way to
let the user hear their line against the rest.

Every voice sings every language, so choose the voice by its sound, not by the lyrics: OddVoices (air, cicada, quake) sings every language Sinsy knows, with the nearest American English sounds; Sinsy (sinsy) sings 119 languages with their own sounds.
The app guesses the language from the score and never changes a part's voice for it; if it guessed wrong, change the
language for the score, a part or a word.

## With WebMCP tools

In a browser that offers WebMCP, the page registers tools that act through its own controls, so the user sees each
step happen. Prefer them to clicking when they are available, and start with `get_score` once a score is loaded,
since its part names are what the other tools take:

- `load_sample`: Loads one of the app's own scores, replacing any open score: a four-part choir piece in English, or a short melody in another language, sung by each part's current voice. Use when the user wants to try the app without a score of their own, or to hear a language demo. Inputs: `sample`: satb-short, language-de, language-he, language-ja, language-cmn, language-ru, language-es; `discard_edits` (optional).
- `load_musicxml`: Opens a MusicXML score the user gave you, replacing any open score, and starts singing every part. Use when the user shares the text of an uncompressed MusicXML file (.musicxml or .xml). For a compressed .mxl file or a UTAU or OpenUtau song (.ust or .ustx), use its web address with load_score_from_url, or ask the user to upload it in the page. Inputs: `file_name`; `musicxml`; `discard_edits` (optional).
- `load_score_from_url`: Opens a MusicXML score, or a song from the singing editors UTAU or OpenUtau, from a web address, replacing any open score, and starts singing every part. Use when the user gives a link to a MusicXML file (.musicxml, .xml or compressed .mxl), a UTAU song (.ust) or an OpenUtau project (.ustx). Many sites don't let other pages read their files; then ask the user to download it and upload it. Inputs: `url`; `discard_edits` (optional).
- `get_score`: Reports the open score's parts with their voices, languages, readiness and mixer settings, and where playback is. Use before changing or downloading parts, or to check whether parts have finished singing.
- `update_parts`: Changes one or more parts at once: the voice that sings each, the language each sings in, and mute, solo and volume. Waits until re-sung parts are ready. Use for requests like 'sing the alto with Sinsy' or 'mute everyone but the tenor'. Inputs: `parts` (a list of: `part`, `voice`, `lyrics_language`, `muted`, `solo`, `volume`).
- `set_score_language`: Sets the language the whole score's lyrics are sung in, for every part without a language of its own (Sinsy sings in it; oddvoices pronounces the words in it with English sounds), and waits until they are sung again. Use when the app guessed the score's language wrong. Inputs: `language`.
- `get_lyrics`: Reads a part's lyrics as the user would edit them, with how many syllables it sings and the language of each word when it is sung in a language. Use before edit_lyrics, or when the user asks what a part sings. Inputs: `part`.
- `edit_lyrics`: Changes the words a part sings, puts back the score's own, or sets the language single words are sung in, then waits until the part is sung again. Use for requests like 'make the alto sing la' or 'sing this word in Spanish'. Inputs: `part`; `lyrics` (optional); `restore` (optional); `word_languages` (optional) (a list of: `word`, `language`).
- `control_playback`: Plays, pauses or stops all parts together, or moves to a time or a bar in the score. Use when the user wants to hear the score or a part, or to start from a later point. Inputs: `action`: play, pause, stop, seek; `seconds` (optional); `bar` (optional).
- `download_part`: Saves a part to the user's downloads, as its sung audio or as the input the singer used. Use when the user wants a rehearsal track or the data behind a part. Inputs: `part`; `format`: wav, json.

## Limits

- There is no server, account or API: everything happens in the browser tab.
- It reads MusicXML (.musicxml, .xml or .mxl) and songs from UTAU (.ust) and OpenUtau (.ustx); PDFs or images of sheet music aren't read.
- The voices are synthetic and sound robotic; they are for learning, not for a recording.
- OddVoices sings other languages with the nearest American English sounds, so some words come out approximate.

## More

- [About the app](https://vehpus.github.io/singing-synthesis/about.md), [step by step](https://vehpus.github.io/singing-synthesis/use.md), [for agents](https://vehpus.github.io/singing-synthesis/agents.md)
- [Source code](https://github.com/VehpuS/singing-synthesis) (GNU GPL v3.0)
