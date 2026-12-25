# Proposal: Open UTAU and OpenUtau songs

## Why

[Issue 88](https://github.com/VehpuS/singing-synthesis/issues/88) (Iepre, Dec 21) asks the app to open UTAU (`.ust`) and OpenUtau (`.ustx`) project files: many songs and arrangements for singing-voice editors are shared in those formats and not as MusicXML. Today such a file fails with "“song.ustx” is not a MusicXML score this app can read." The free converter UtaFormatix can turn one into MusicXML, but it writes one file per part, so the parts can't be played together here.

A spike (Dec 25; design, "What the spike showed") turned real public songs into MusicXML outside the app and opened the results on the live site. Parts, words, tempo changes, score view and both engines worked with no change to the app. What needs care is the lyrics and hand-timed notes, not the formats.

One person has asked so far, so this change is kept small: the notes and words, not the editors' singing details.

## What Changes

- `readScoreFile` recognises a `.ust` or `.ustx` file by its content and turns it into MusicXML text, in a module loaded only when such a file arrives (as the .mxl reader is). Everything after that (parts, mixer, voices, lyric editing, score view, WAV export) is unchanged.
- Kept from the file: tracks as parts with their names, notes, rests, tempo changes, time signatures, key, words, and the language OpenUtau's phonemizer names.
- Words are written one syllable per note: English words over "+" notes are split, Japanese in Latin letters becomes kana, and sound-pair lyrics ("a か") become the syllable.
- Songs timed by hand are rounded to sixteenth notes, so the score can be read.
- A line above the parts names what was left out (pitch bends, vibrato, expressions, audio tracks) when the file has it. A file that can't be opened says why. While a file is dragged over the window, the page says "Drop the file to load it", not "Drop the MusicXML file".
- `load_score_from_url` opens these files too; the guide, the empty state and the agent pages name the formats; a new skill version.

Out of scope:

- Pitch bends, vibrato, dynamics and other expressions (follow-up F.3: Sinsy's input has no place for them, OddVoices' does).
- UTAU voicebanks: songs are sung by the app's own voices.
- A piano-roll view: the generated MusicXML gives the score view real notation.
- Exporting to `.ust` or `.ustx`, and other editors' formats (`.svp`, `.vsqx`, MIDI).
- Audio tracks inside an OpenUtau project (it stores only their path on the author's computer).

Design skills consulted: `laws-of-ux` (Tesler's law: the app takes on the conversion; Postel's law: accept the file by its content), `modern-web-guidance` (`TextDecoder` reads Shift-JIS, so no encoding library; dynamic import), `mobile-web-runtime-debugging` (the file input keeps no `accept` filter, or iOS would grey these files out), `ui-consistency` (errors use the existing alert, and the left-out line sits with the language and verses above the parts).

Every screen that changes is drawn in `mockups/screens.html` (phone portrait and landscape, desktop, light and dark), for the user's approval before section 3 is built.

## Capabilities

### Modified Capabilities

- `score-files`: opens .ust and .ustx files.
- `agent-tools`: `load_score_from_url` opens them too.
- `user-guide`: the guide names them and says what is left out.
