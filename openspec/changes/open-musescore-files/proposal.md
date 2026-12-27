# Proposal: Open MuseScore files

## Why

Most scores that reach this app are written in MuseScore, and each has to be exported as MusicXML first (File → Export → MusicXML). Uploading MuseScore's own file (`.mscz`) fails with "“Evening song.mscz” has no MusicXML score inside." The user asked on Dec 27 which other popular formats to support, then for a test of this one, and suggested basing the reader on MuseScore's own open source code.

The test (Dec 27; design, "What the test showed") wrote a small trial reader from that code. On 267 public songs saved by MuseScore 4, its notes and words matched MuseScore's own MusicXML export in 260, and on all 28 songs compared from MuseScore 3. It is about 5 KB gzipped. The ready-made alternative, webmscore, is about 8 MB gzipped and returns an empty score, with no error, for most files saved by MuseScore 4.2 to 4.4.

## What Changes

- `openScore` recognises a MuseScore score by its content (`.mscz`, and the uncompressed `.mscx` inside it) and turns it into MusicXML text, in a module loaded only when such a file arrives, as the .mxl and UTAU readers are. Everything after that (parts, mixer, voices, verses, lyric editing, score view, WAV export) is unchanged.
- Read from the file: parts with their names, notes, rests, ties, tuplets, grace notes, words in every verse, key and time signatures, clefs, repeats and endings, D.C., D.S. and coda, and tempo marks, hidden ones too.
- Scores saved by MuseScore 3 and 4 open. One saved by an older version says to save it again in MuseScore 3 or 4.
- The reader checks its own result: when the parts don't line up bar by bar, or notes in the file didn't arrive, the app says it can't read the file yet and how to export it, rather than showing a wrong or empty score.
- The start page, the guide and the agent pages name `.mscz`. The main button says "Upload score" instead of "Upload MusicXML", since a MuseScore file isn't MusicXML.
- `load_score_from_url` opens these files too; a new skill version.
- The app is called **Score Singer** everywhere, in a PR of its own that can merge first (design Decision 8). "MusicXML Singer" names one format of four, and phones show "Singer". The user asked on Dec 27 for one name that fits every format, and chose this one.

Out of scope:

- Files from MuseScore 1 and 2 (follow-up F.8).
- Gradual tempo changes (rit., accel.), which MuseScore plays but its MusicXML export carries as text only (follow-up F.5).
- MuseScore's page layout, playback sounds, mixer settings and the separate part scores inside a `.mscz`.
- Saving `.mscz` files.
- Other notation programs' own files (Sibelius, Finale, Dorico).

Design skills consulted: `laws-of-ux` (Tesler's law: the app takes on the export step; Postel's law: accept the file by its content; Jakob's law: a button named for what people have, not for a format), `modern-web-guidance` (`DOMParser` and the app's own zip reader, so no new dependency; dynamic import), `mobile-web-runtime-debugging` (the file input keeps no `accept` filter, or iOS would grey `.mscz` files out), `ui-consistency` (errors use the existing alert).

Every screen that changes is drawn in `mockups/screens.html` (phone portrait and landscape, desktop, light and dark). It waits for the user's approval (task 0.1).

## Capabilities

### Modified Capabilities

- `score-files`: opens .mscz and .mscx files.
- `agent-tools`: `load_score_from_url` opens them too.
- `user-guide`: the guide and the start page name them.
- `app-layout`: the top bar shows the whole name in every layout.

### New Capabilities

- `app-name`: one name wherever the app is named; links and installs made under the old name keep working.
