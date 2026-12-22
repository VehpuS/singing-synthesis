# Design: Open compressed .mxl scores

## How an .mxl file is packed

An .mxl file is a zip archive (MusicXML 3.0 onwards; MusicXML 4.0 tightened the rules):

- `META-INF/container.xml` lists the archive's root files: `<container><rootfiles><rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/>…`. The first `rootfile` is the score. Later ones may be other renderings (a PDF, for example). Older files often leave out `media-type`.
- MusicXML 4.0 files start with a `mimetype` entry, stored (not compressed), holding `application/vnd.recordare.musicxml`. Older files don't have it.
- Entries are stored (method 0) or deflated (method 8). Exporters may write sizes after the data (general-purpose flag bit 3), so the central directory at the end of the archive, not the local headers, is the reliable source of sizes and offsets.
- The score itself is ordinary MusicXML text, usually UTF-8, sometimes UTF-16 with a byte order mark (older Finale exports).

The real file used in exploration (music21 corpus, `bach/bwv66.6.mxl`, 2.3 KB) holds `bwv66.6.xml` (51.8 KB, deflated) and a `container.xml` without `media-type` or `mimetype` entry.

## Decision 1: Recognise a zip by its first bytes, not its name

`readScoreFile(file)` reads the file's bytes once. If they start with the zip signature `PK\x03\x04`, it is opened as .mxl; otherwise it is decoded as text, exactly as `file.text()` does today. So an .mxl renamed to .xml opens, and a .musicxml file is never mistaken for a zip.

The file input keeps no `accept` filter: iOS greys out files whose type an `accept` list doesn't name, and .mxl has no registered type there, so a filter would hide the very files this change is for.

Alternatives: go by the extension (fails for renamed files and for downloads that lose their name); add `accept=".musicxml,.xml,.mxl"` (hides .mxl on iOS).

## Decision 2: Unzip with the browser's built-in Compression Streams (chosen by the user on Dec 22)

The app reads the zip's central directory itself (a few dozen lines: find the end-of-central-directory record, walk the entries, find the local header and the data) and inflates deflated entries with `DecompressionStream("deflate-raw")`, which every current browser has (Chrome and Edge 103, Firefox 113, Safari 16.4 and later). No new dependency, a module of about 2 KB, loaded with a dynamic `import()` only when a zip arrives.

Options for the user:

| Option | Cost | Risk |
| --- | --- | --- |
| **A. Built-in `DecompressionStream` and a small zip reader in the app (recommended)** | no dependency; about 150 lines with tests | the zip reading is ours to get right; covered by unit tests over stored, deflated, data-descriptor, MusicXML 4.0 and damaged archives |
| B. [fflate](https://github.com/101arrowz/fflate) (MIT, maintained, tree-shakes to a few KB for unzip) | a new runtime dependency, its updates to follow | small; it also handles ZIP64, which scores never need |
| C. JSZip as a direct dependency | tens of KB more in the bundle (OSMD's copy is sealed inside its own prebuilt file, so the app's import would be a second copy) | small, but heavy for this job |

Ruled out: OpenSheetMusicDisplay's own `MXLHelper` (it would load the 1.1 MB score viewer, which is lazy-loaded today, before any part could be read, and it feeds only the viewer, while the app parses the text itself).

A browser without `deflate-raw` (older than the versions above, mainly iPhones and iPads that can't update past iOS 16.3) gets a clear message (Decision 4) rather than a failure, and no fallback library: the user chose "Built-in plus a message" when asked whether older browsers need a fallback.

## Decision 3: Find the score inside

1. Read `META-INF/container.xml` with `DOMParser` and take the first `rootfile` whose `media-type` is absent or a MusicXML type (`application/vnd.recordare.musicxml+xml` or `application/vnd.recordare.musicxml`). Its `full-path` names the entry.
2. With no container, or a container that names no usable entry, take the archive's only `.musicxml` or `.xml` entry outside `META-INF/`. More than one candidate and no container: the error in Decision 4.
3. Inflate that entry only. Decode it as UTF-16 when it starts with a UTF-16 byte order mark, otherwise as UTF-8 (a UTF-8 byte order mark is dropped).

Encrypted entries (flag bit 0) and methods other than 0 and 8 are refused. CRC-32 is not checked: the inflater already fails on corrupt deflate data, and `readScore` fails on text that isn't MusicXML.

The file's own name (for example "Ave verum.mxl") is kept as the score's name: the status line says "Reading “Ave verum.mxl”…" and errors name it.

## Decision 4: Errors say what to do, through the existing alert

`readScoreFile` throws a `ScoreFileError` with a message for people. `loadScore` catches it from the text promise, ends the loading state, shows the message in the upload alert and keeps the current score, as it does for `readScore`'s errors. (Today a rejected text promise only ends the loading state; the sample loader catches it itself, and keeps doing so for network errors.)

| Case | Message |
| --- | --- |
| Zip, but damaged (no end record, bad offsets, inflate fails) | “Ave.mxl” looks like a compressed MusicXML file, but it's damaged. Download it again, or export it as uncompressed MusicXML (.musicxml). |
| No MusicXML score inside | “Ave.mxl” has no MusicXML score inside. |
| Encrypted or an unknown compression method | “Ave.mxl” is compressed in a way this app can't open. Export it as uncompressed MusicXML (.musicxml). |
| The score inside is over 25 MB | “Ave.mxl” holds a score over 25 MB, too large to open here. |
| The browser has no `deflate-raw` | This browser can't open compressed .mxl files. Update it, or export the score as uncompressed MusicXML (.musicxml). |

The 25 MB limit is on the inflated score and is enforced while inflating (the stream stops at the limit), whatever size the archive claims, so a crafted archive can't fill the phone's memory. It is far above any choir score (the app's largest sample is about 20 KB; a long orchestral score is a few MB). Uncompressed uploads keep having no limit.

The agent tools pass these messages on as their errors.

## Decision 5: The agent tools

- `load_score_from_url` reads the response as bytes, keeps its 5 MB limit on what it downloads, and opens a zip through the same reader (so the 25 MB limit applies to the inflated score, as for an upload). The ".mxl can't be read yet" refusal goes. The file name still comes from the address.
- `load_musicxml` stays text-only (Decision 6).
- Descriptions: `load_score_from_url` says "a MusicXML file (.musicxml, .xml or compressed .mxl)"; `load_musicxml` says it takes the text of an uncompressed file, and that an .mxl should be given by its address or uploaded by the user. `content.ts` lists .mxl among the files read, and the "uncompressed only" limit line goes. The skill's text changes, so `SKILL.version` becomes 1.6.0; `npm run agent-docs` rewrites `agents.md`, `about.md`, `llms.txt`, the skill and the evals schema.

## Decision 6: An .mxl through `load_musicxml` (not now)

An agent holding an .mxl file (one the user attached in a chat, say) could send it as base64 in a new optional `mxl_base64` argument. Recommended: leave it out for now. Agents that have a file usually have its address or can ask the user to upload it, a base64 argument of several MB is awkward for a tool call, and a second way to pass a score makes the tool harder to choose correctly. Kept as follow-up F.1 if the user wants it.

## Decision 7: The guide and the page's own text

- Getting started: "The app reads MusicXML files: uncompressed .musicxml and .xml, and compressed .mxl. It can't read PDFs or pictures of sheet music."
- Free scores to try: "Download the score's MusicXML file (.musicxml or .mxl), then choose **Upload MusicXML** or drop it on the window." The MuseScore re-export sentence goes.
- When something goes wrong: "The file doesn't open: download it again, or export it from your notation program as MusicXML (.musicxml or .mxl). The message under the top bar says what went wrong."
- Empty state (desktop): "or drop a MusicXML file (.musicxml or .mxl) anywhere on this window".
- `use.md` is rewritten from the guide by `npm run agent-docs`. The user guide's follow-up U.4 is ticked with a pointer to this change.

## Viewports

No control is added or moved. Phone portrait (390 × 844) and phone landscape (844 × 390): the Upload button opens the system file chooser, which shows .mxl files (no `accept` filter); the loading skeleton and the error alert behave as for any upload. Desktop (1440 × 900): the same, plus drop anywhere on the window, whose hint line gets longer by a few words (it wraps at narrow desktop widths like any body text). The browser scenario (task 2.3) uploads at all three viewports.

## What emulation can't show

- Picking an .mxl from the iPhone Files app and from Android's file picker (Downloads, Google Drive) in the real browsers: that it isn't greyed out and opens (manual checks 3.1 and 3.2).
- Real .mxl downloads from CPDL and MuseScore.com/OpenScore, which may use packing details the generated test archives don't (manual check 3.3).
- Dragging an .mxl from Finder or Explorer onto the desktop window (manual check 3.4).
