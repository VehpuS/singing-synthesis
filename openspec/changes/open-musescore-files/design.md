# Design: Open MuseScore files

## The format

Read in MuseScore's source at 4.7.8 (`src/engraving/rw/`, GPL-3.0-only).

- A `.mscz` is a zip: `META-INF/container.xml` lists its files, among them one `.mscx` at the top (the score), a style file, a thumbnail, and in MuseScore 4 separate part scores under `Excerpts/`. A `.mscx` is the same score text, uncompressed.
- The `.mscx` is XML: `<museScore version="4.60">`, then `<Score>` with `<Part>`s (names, instruments, their staves) and one `<Staff>` each holding `<Measure>`s. A measure has up to four `<voice>`s, each a list of `<Chord>`, `<Rest>`, `<Tuplet>`, `<Tempo>`, `<KeySig>` and so on, in order of time.
- Pitches are MIDI numbers at sounding pitch, with a spelling (`tpc`). Lengths are names ("quarter") with dots, scaled by the tuplets around them. Ties, endings and ottavas are "spanners" with a start and an end.
- The version in the first line is the format's, not the program's. MuseScore 3 wrote 3.01 and 3.02. MuseScore 4 has raised it seven times, from 4.00 (Dec 2022) to 4.70 (May 2026). MuseScore's own code reads all of 4.60 and 4.70 with one reader, 4.10 to 4.50 with another, and 3.x and 4.00 with one each; for what this app uses, the differences are a few renamed elements.

## What the test showed

A throwaway reader (266 lines, not in this repo) was compared with MuseScore's own exports on Dec 27. Songs came from the [OpenScore Lieder corpus](https://github.com/OpenScore/Lieder) (CC0), which publishes each song as `.mscz` and as MusicXML; none is in this repo.

| Files | Result |
| --- | --- |
| 1,462 songs saved by MuseScore 4.5 and 4.6 | all open; in all 81,147 bars the parts are the same length |
| 267 of them whose MusicXML was exported by the version that saved them | 260 match on every note and word (242,028 notes, 45,536 syllables) |
| 28 older versions of such songs (format 3.01), exported here with MuseScore 3.2.3 | every note and word matches, and every tempo |
| the 10 `.mscz` and `.musicxml` pairs in `src/oddVoiceJSON/tests` (nine from 3.6.2, one from 4.4.4) | the app gets the same notes, times and words from both |
| 570 layout test files in MuseScore's repository (formats 4.00 to 4.70) | all open |

- The seven songs that differ: three have a local time signature (Decision 4), two have words on rests, one has two syllables joined on a note (follow-up F.1), and one song's two files hold different music.
- Through the app's own `readScore`, what differs beyond that is the time of some notes, in 18 of the 136 voices with words in the songs from MuseScore 4.6: a tempo mark in the middle of a note takes effect a little earlier or later (hundredths of a second), and hidden tempo marks in MuseScore 4.6's MusicXML are missed by the app today, though not from `.mscz` (follow-up F.2).
- Two converted scores were opened on the live site by hand: a song for four men's voices and piano, and a two-part Hebrew test. Notes, words and audio were ready. Nobody has listened to them yet.
- Not compared: a whole song saved by MuseScore 4.7 with its own export (task 3.3).

## Decision 1: Turn the file into MusicXML text, where .mxl is unpacked

`openScore` (`src/scoreFiles/index.ts`) gains two cases:

- a zip whose entries hold a `.mscx` outside `Excerpts/`: the score its container lists, or the only one, is unpacked with the app's own zip reader (`zip.ts`), under the 25 MB limit that .mxl has. A zip with none stays an .mxl.
- text that starts with `<` and whose root element is `museScore`: an uncompressed `.mscx`. It is held to the same 25 MB, by the file's size, before any of it is parsed.

Both load `src/scoreFiles/museScore/` with a dynamic `import()`. The text is parsed with the browser's `DOMParser`, which `mxl.ts` already uses. A file with a `<!DOCTYPE` is refused before parsing, since MuseScore writes none and one can hide entities that expand without end.

Alternatives: go by the file name (fails for renamed files and for addresses without one); feed the app's note events directly (the score view needs MusicXML anyway).

## Decision 2: A reader of our own, written from MuseScore's source

| Option | Download | Accuracy | Upkeep |
| --- | --- | --- | --- |
| **A. A reader of our own (recommended)** | about 5 KB gzipped in the trial, a little more with Decision 5 | see the test above | a check when MuseScore's format changes, about twice a year; Decision 6 catches what a check misses |
| B. [webmscore](https://www.npmjs.com/package/webmscore) 1.2.1 (Jan 2023) | about 8.4 MB gzipped | 182 of 182 songs opened with the right notes and words, but 165 lost a key signature, and 44 of 58 test files saved by MuseScore 4.2 to 4.4 came back empty with no error | no release since |
| C. A newer build of webmscore | about 12.3 MB gzipped for MuseScore 4.6.5 (measured, not run) | MuseScore's own, by its source | forks that aren't on npm under their own name, or one built by a third party |
| D. Tell people how to export | nothing | MuseScore's own | none; this is today's behaviour |

B and C are a large download on a phone, for one file type. The licences allow all of them: MuseScore and webmscore are GPL-3.0, and so is this repo. The reader's files say that they are based on MuseScore's source, with its copyright line.

## Decision 3: Which versions open

| Format | Saved by | What happens |
| --- | --- | --- |
| above 3.00, up to 4.70 | MuseScore 3 and 4 | opens |
| above 4.70 | a later MuseScore | opens when Decision 6's checks pass; otherwise the message says to export it |
| 3.00 and below | MuseScore 1, 2 and early tests of 3 | the message says to save it again in MuseScore 3 or 4, which open such files |

Formats have grown by adding and renaming elements, so refusing every new one would break the app on the day MuseScore updates, though most scores would open.

## Decision 4: What is written, and where it differs from MuseScore's export

The reader follows MuseScore's own MusicXML export (`exportmusicxml.cpp`), so a score sounds and looks the same whichever file is uploaded: one part for each MuseScore part, named by its long name; a part on two staves stays one part; voices keep their numbers; percussion is written as unpitched; bars under a repeat sign (%) are written out; small notes that MuseScore doesn't play are written as cue notes. It differs on purpose in three places:

- **Hidden tempo marks are written like the others.** MuseScore plays them. Its MusicXML export left them out in 4.5, and since 4.6 writes them in a place this app doesn't read (follow-up F.2). "A tempo" and "Tempo I" marks that follow their text go back to the earlier tempo, by MuseScore's rule (`Score::rebuildTempoAndTimeSigMaps`): the number stored with them can be out of date.
- **Local time signatures keep the parts together.** Where one staff has 4/4 against another's 6/8, MuseScore's export writes the staff's lengths unscaled, so its bars come out shorter than the other parts'. The reader scales them.
- **Pitches are written as they sound.** MuseScore's export writes a transposing instrument's written pitch and a `<transpose>`, which this app doesn't read (follow-up F.4).

`<divisions>` is the smallest number that writes every length in the score exactly (at most 2,520 in the test songs). Above 1,000,000 the file is refused.

## Decision 5: A score that reads well

The trial wrote no beams, so runs of short notes had separate flags. The reader groups eighths and shorter into beams by the beat (by the dotted beat in 6/8 and the like), broken at rests and where the file says so (`BeamMode`). The title is the file's title text, or its `workTitle` when there is none; without either the score view shows its own "Untitled Score", as now. Line breaks, spacing, slurs and dynamics aren't carried over: the score view does its own layout, and the app doesn't sing them.

Alternative: the score view's own automatic beaming. It would also beam MusicXML scores that leave sung notes unbeamed on purpose.

## Decision 6: Never a wrong or an empty score

webmscore showed how this fails: a file in a newer format gave an empty score and no error. So before the text is returned:

- every voice's notes and rests fit its bar, and every part's bar has the same length;
- the number of notes written is the number of `<Note>` elements in the score's staves (repeat signs aside).

When a check fails, or an element the notes depend on can't be read, the file is refused with a message. Errors go through `ScoreFileError` and the existing alert above the parts, and the current score stays (`mockups/screens.html`, 3):

| Case | Message |
| --- | --- |
| A zip or XML that can't be read | “Evening song.mscz” looks like a MuseScore score, but it's damaged. Save it again in MuseScore. |
| Format 3.00 or below | “Evening song.mscz” was saved by an old version of MuseScore. Open it in MuseScore 3 or 4, save it again, and upload that file. |
| A check above fails | “Evening song.mscz” has something this app can't read yet. In MuseScore, export it as MusicXML (File → Export) and upload that file. |
| No notes | “Evening song.mscz” has no notes to sing. (as for songs today) |
| Over 25 MB | “Evening song.mscz” holds a score over 25 MB, too large to open here. (as for .mxl today) |
| A browser without `deflate-raw` | This browser can't open “Evening song.mscz”. Update it, or export the score from MuseScore as uncompressed MusicXML (.musicxml). |

Nothing is left out that a MusicXML export would have kept, so there is no line above the parts, as there is for UTAU songs.

## Decision 7: Where the format is named

The words, as drawn in `mockups/screens.html` (2 and 4):

| Where | Words |
| --- | --- |
| Start page, the button; and the icon button's name on a phone with a score open | Upload score |
| Start page, the sentence on formats, in every layout | Open a MuseScore file (.mscz) as it is. From Sibelius, Finale or Dorico, export MusicXML first (File → Export → MusicXML). Songs from UTAU and OpenUtau (.ust, .ustx) open too. |
| Start page, desktop's drop hint | or drop a file (.mscz, .musicxml, .mxl, .ust or .ustx) anywhere on this window |
| Guide, "Get started" | The app opens MuseScore's own files (.mscz), saved by MuseScore 3 or 4, and MusicXML, the format Sibelius, Finale and Dorico export (File → Export → MusicXML): uncompressed .musicxml and .xml files and compressed .mxl files. It can't read PDFs or pictures of sheet music. |
| Guide, "Free scores to try" | Download the score's MuseScore file (.mscz) or MusicXML file (.musicxml or .mxl), then choose **Upload score** or drop it on the window. |
| Guide, "When something goes wrong", "The file doesn't open" | A score saved by MuseScore 1 or 2 opens after you save it again in MuseScore 3 or 4. |

**For the user to decide with the mockups: the button.** "Upload MusicXML" was kept when UTAU songs came, because nearly every visitor had MusicXML. Many visitors have a MuseScore file, and that button tells them they can't use it. Recommended: "Upload score", drawn in the mockups.

`load_score_from_url`'s description, `content.ts` and the skill (a new minor version) name `.mscz` too. `load_musicxml` stays for MusicXML text.

## Decision 8: One name, Score Singer

The user chose the name on Dec 27 from three (the others were Pocket Choir and Choirling). A search of the web, the app stores, GitHub and Product Hunt that day found no music app called Score Singer, only two small projects named "Solfege Score Singer" on GitHub. Trademark registers and web addresses weren't checked.

**What changes**, in one PR:

| Where | From | To |
| --- | --- | --- |
| Top bar, landscape and desktop | MusicXML Singer | Score Singer |
| Top bar, phone portrait | Singer | Score Singer, with the status under it |
| About: its heading, dialog and first sentence | MusicXML Singer sings every part of a MusicXML choir score | Score Singer, formerly MusicXML Singer, sings every part of a choir score |
| "A newer version of … is ready", the Help guide, the page title, `.env.*`, link previews and `og-image` | MusicXML Singer | Score Singer |
| The link preview's last line and the one-line description | your MusicXML score; a MusicXML choir score | your own score; a choir score |
| Agent pages, catalogs, JSON-LD, the skill (a new minor version), the plugin's display name | MusicXML Singer | Score Singer, with "MusicXML Singer" as JSON-LD `alternateName` and once in `about.md`, so a search for the old name still finds it |
| Both READMEs, `.agents/skills`, the skill release's notes | MusicXML Singer | Score Singer |

The name is written once for the app and the agent pages (`APP_NAME`), and the components read it instead of repeating it. "MusicXML" stays wherever it means the format, and in the skill's description, which is how assistants find it.

**The phone's top bar.** With a score open, 210 px are left beside the three icons at 390 px. "Score Singer" on the same row as the status would take 112 of them. So on an upright phone the status moves to a second line under the name, inside the same 56 px bar: the name shows whole, and the status gets 190 px of text where it has about 125 today, enough for "Generating audio · 2 of 4". The row grows with the reader's text size instead of cutting it. At 320 px the name still fits (140 px beside the icons). Landscape and desktop keep one row.

**What keeps the old name, on purpose:**

- The address (`vehpus.github.io/singing-synthesis`), the repository, the folder `musicxml-singer-with-oddvoices` and the package name. Shared links, Product Hunt's link and the deployment depend on them.
- The plugin's id, `musicxml-singer@vehpus`, and the skill's id, `singing-synthesis`. People have installed them under those ids, and a new id would leave those installs without updates.
- Tool names (`load_musicxml`), and skill versions already released.
- Finished plans and their mockups in `openspec/`, which record what was true then.
- An icon already on someone's Home Screen: the phone keeps the label it was added with.

**Outside this repository**, after the new name is live, each on the user's own word: Product Hunt's page and pictures, the launch video, his GitHub profile README and his homepage.

Alternatives: keep the old name and only fix the phone (still names one format); rename the address too (GitHub Pages doesn't redirect a renamed repository's site, so every shared link would break).

## Rollout

0. The new name (section 5) is independent of the reader and can merge first.

1. The reader merges first, with its tests, connected to nothing. Visitors see no change.
2. One PR connects it to Upload, drop and `load_score_from_url`, with the messages and browser tests. This is the release: reverting that one PR turns the feature off.
3. The user tries his own scores on the live site (section 3).
4. Then the start page, the button, the guide, the agent pages and the skill name the format.

## Viewports

No control is added or moved. Phone portrait (390 × 844) and landscape (844 × 390): the start page's sentence is one row longer at most, "Upload score" is shorter than today's words, and the system file chooser shows `.mscz` files because the input has no `accept` filter. An error takes up to four rows at 390 px. Desktop (1440 × 900): the same, plus drop on the window. Browser scenarios upload at all three.

## Speed

In Node, a song takes 0.06 s in the middle case and 0.4 s for the largest (3.2 MB of XML). The work runs on the page's thread, behind the loading skeleton, as the other readers do. Task 1.6 measures the largest with the browser slowed four times; over 1 s, the reader moves into the score reader worker, with `fast-xml-parser` in place of `DOMParser`, which workers don't have.

## What emulation can't show

- Picking a `.mscz` from iOS Files and Android's picker, and from a MuseScore.com download (3.1, 3.2).
- Scores saved by the user's own MuseScore, with its fonts, styles and plugins (3.3).
- How the songs sound (3.4).
