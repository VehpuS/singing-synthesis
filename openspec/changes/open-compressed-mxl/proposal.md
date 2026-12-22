# Proposal: Open compressed .mxl scores

## Why

The user asked (Dec 22): "Let's explore the .mxl follow up in a new dedicated task." The follow-up is the user guide's U.4: many free scores come only as compressed .mxl files (seen while choosing the guide's sources), and MuseScore offers .mxl as one of its two MusicXML export choices, but the app reads only uncompressed .musicxml and .xml files. Today the Help guide's "Free scores to try" section tells people to open such a file in MuseScore and export it again, a step many singers can't take on a phone. An .mxl dropped or uploaded today is read as text and fails with "“file.mxl” is not a MusicXML score this app can read.", which doesn't say what to do.

An .mxl file is a zip archive holding the MusicXML file. Its `META-INF/container.xml` names the score inside (the first `rootfile`'s `full-path`), and since MusicXML 4.0 the archive starts with a stored `mimetype` entry. Opening one needs three steps the app doesn't have: recognise the zip, find the score inside, and inflate it. Everything after that (reading the parts, the score view, synthesis) is unchanged, because the inflated text is ordinary MusicXML.

Exploration (Dec 22): every upload and drop goes through `useSinger().loadFile`, which calls `loadScore(file.name, file.text())`; the agent tool `load_score_from_url` refuses a file that starts with `PK` and says .mxl can't be read yet; `load_musicxml` takes text only; `?sample=` links name only the app's bundled samples, which stay uncompressed. A 50-line prototype that reads the zip's central directory and inflates with the browser's `DecompressionStream("deflate-raw")` opened a real .mxl (the Bach chorale BWV 66.6 from the music21 corpus), and the app's `readScore` read its four parts.

## What Changes

- A small module, `src/scoreFiles/`, turns a chosen file into MusicXML text: a file that starts with the zip signature is opened as .mxl, whatever its name; anything else is read as text, as today. For an .mxl it finds the score through `META-INF/container.xml` (falling back to the archive's only MusicXML file), inflates it, and decodes it (UTF-8, or UTF-16 with a byte order mark). The .mxl code is loaded only when a zip arrives.
- `loadFile` uses it, so the Upload button, drop on desktop and the loading skeleton all work for .mxl with no new controls. A damaged or unusable .mxl shows its own message in the existing error alert, and the current score stays.
- `load_score_from_url` opens an .mxl address the same way instead of refusing it. Tool descriptions and agent docs say .mxl is read; the skill becomes 1.6.0.
- The Help guide, `use.md`, the empty state's drop line and the agent pages stop saying .mxl can't be read, and the MuseScore re-export step goes.
- Tests: unit tests for the reader (built from zips made in the test with `CompressionStream`), `useSinger`, the agent tool and the guide; a browser scenario uploading an .mxl at the three viewports and dropping one on desktop.

Out of scope:

- `load_musicxml` taking an .mxl (binary) as base64. The choice is the user's (design Decision 6); the plan's default leaves it as a follow-up.
- Reading UTF-16 in uncompressed .musicxml files (today `file.text()` assumes UTF-8): a follow-up, since no report of it has come in.
- Opening other formats (MuseScore's .mscz, PDFs, pictures).
- Saving or downloading the score as .mxl.
- Registering the app as a handler for .mxl files on the device (an installed web app's `file_handlers`).

Design skills consulted: `laws-of-ux` (Tesler's law: the app, not the singer, takes on the unzip step; Postel's law: accept the file by its content, not its name), `modern-web-guidance` (Compression Streams API as a built-in instead of a library; dynamic import for code most visits don't need), `mobile-web-runtime-debugging` (iOS greys out files a file input's `accept` list doesn't name, and .mxl has no registered type there, so the input keeps no `accept` filter).

## Capabilities

### New Capabilities

- `score-files`: which score files the app opens and how it reads them.

### Modified Capabilities

- `agent-tools`: `load_score_from_url` opens .mxl addresses.
- `user-guide`: the guide says .mxl files open directly.
