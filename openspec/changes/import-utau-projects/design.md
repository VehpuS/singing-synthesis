# Design: Open UTAU and OpenUtau songs

## The two formats

Checked in OpenUtau's source (MIT: `Classic/Ust.cs`, `Format/USTx.cs`, `Ustx/UProject.cs`, `Ustx/UNote.cs`) and UtaFormatix 3's (Apache 2.0: `Ust.kt`, `Ustx.kt`). Both count 480 ticks to a quarter note and number pitches as MIDI does (60 is C4).

- **.ust** is text in sections: `[#VERSION]`, `[#SETTING]` (`Tempo=`, `ProjectName=`, sometimes `Charset=`), then `[#0000]`, `[#0001]`… for the notes and `[#TRACKEND]`. A note has `Length`, `Lyric`, `NoteNum` and sometimes its own `Tempo`. The lyric `R` is a rest. One file is one voice, and it has no time signature. Files are Shift-JIS or UTF-8, and some write tempo with a decimal comma.
- **.ustx** is YAML (current version 0.10): `tempos`, `time_signatures`, `tracks` (`track_name`, `phonemizer`), `voice_parts` (`track_no`, `position`, `notes`) and `wave_parts`. Note positions count from their part's start, and a track can have several parts. Files older than 0.6 have one `bpm`, `beat_per_bar` and `beat_unit` for the song. The lyric `+` is the next syllable of the word before; `+~` and `+*` hold the syllable.

## What the spike showed

A throwaway converter read about 30 public files. Songs were opened on the live site by hand and sung with the site's own engines (audio samples were given to the user, Dec 25). Test songs belong to their authors, so none is in this repo.

| Song | What happened |
| --- | --- |
| OpenUtau, English, 3 tracks | 3 parts with their names, clean notation, all words |
| OpenUtau, Japanese in Latin letters, 3 tempos | tempo changes right; sung as English letters until turned into kana |
| OpenUtau, Russian, timed by hand | sung right; the score was unreadable (chains of tied 64ths and shorter) |
| UTAU, "Daisy Bell" | clean notation, one syllable per note as written |

- English OpenUtau files write whole words and continue them with "+": 283 of 1,544 words in the English songs. OddVoices gives each started note one syllable, so "really" on one note takes the next note as well and the next word is never sung in its place (checked with the live engine: "really me" and "really zoo" on two notes give the same audio). Words must be split.
- Sinsy lands within half a semitone on 95 to 100% of notes in every song. Air slides between pitches: on notes of 0.4 s or longer it is on pitch, but on notes under 0.2 s its median error is 0.7 of a semitone. Fast songs will sound less in tune on Air. This is the voice's behaviour on any fast score, not the import's (follow-up F.2).
- **Sound quality: passed.** The user listened to the samples (Dec 25: 11 clips of the four songs, on Air and on Sinsy, the Russian song with rounded and with original timing) and they sound good to him. So the import can be built on both engines as they are; truer pitch on Air's short notes (F.2) is an improvement, not a condition.
- On Air, a Japanese "ん" on a note of its own is sung "ah", since OddVoices needs a vowel (Decision 5).

## Decision 1: Turn the file into MusicXML text, where .mxl is unpacked

`openScore` (`src/scoreFiles/index.ts`; `scoreTextFromBytes` before this change) already turns a zip into MusicXML text. It gains two more cases, and gives the sentence of Decision 6 beside the text:

- the text starts with `[#VERSION]` or `[#SETTING]` (after a byte order mark or blank lines): `.ust`;
- the text doesn't start with `<` and has a line starting `ustx_version:`: `.ustx`.

Both load `src/scoreFiles/utau/` with a dynamic `import()`: `readUst` and `readUstx` give one plain model (tracks, notes in ticks, tempos, time signatures, what was left out), `lyrics.ts` gives notes their syllables, and `toMusicXml.ts` writes the text.

Alternatives:

- Feed the app's note events directly, with no MusicXML: the score view needs MusicXML anyway, and there would be two ways into the engines to keep in step.
- Use UtaFormatix's code: it is a Kotlin application, and it writes one MusicXML file per track.
- Go by the file name: fails for renamed files and for addresses without one.

## Decision 2: Read .ustx with js-yaml, as plain strings

[js-yaml](https://github.com/nodeca/js-yaml) 5.6.1 (MIT; its one dependency, argparse, is PSF-2.0 and used only by its command-line tool) reads the largest file tried (270 KB) in under 20 ms in Node and adds about 22 KB gzipped, only to the module loaded for these files. It is read with `FAILSAFE_SCHEMA`, which leaves every value a string: a lyric such as "no", "12", "~" or "y" stays what the author typed, and the reader turns the few numeric fields it needs into numbers.

A file from the web can be hostile, so the reader sets bounds, and passing one is a `ScoreFileError` (Decision 6), never a hang:

- 25 MB of text, checked before parsing, as for .mxl;
- `maxDepth: 100` (js-yaml's default, set explicitly): 100,000 nested lists are refused in 3 ms;
- `maxAliases: 0`: OpenUtau writes no aliases, so any alias is refused, and a few lines can't stand for millions of values;
- after parsing, on both formats: at most 64 tracks, 50,000 notes, 2,000 bars and 2,000 tempo changes, a pitch from 0 to 127, a tempo from 10 to 1,000, and positions and lengths that are finite and not negative. The bar limit matters most: one note at a huge position would otherwise make millions of empty bars.

| Option | Cost | Risk |
| --- | --- | --- |
| **A. js-yaml (recommended)** | a new dependency, 22 KB gzipped in a lazy chunk | small; widely used |
| B. A reader of our own for the YAML OpenUtau writes | no dependency; 150 lines or more with tests | quoted, folded and flow values are easy to get wrong, and files edited by hand or written by other tools vary |

The user chose A on Dec 26. `.ust` needs no library: `TextDecoder` reads Shift-JIS in every browser the app supports. The encoding is the file's `Charset=` when the browser knows it, else UTF-8 when the bytes are valid UTF-8, else Shift-JIS. UTAU sometimes writes a tempo of 500,000 in the settings and the real one on the first note; the note's is taken then, as OpenUtau does.

## Decision 3: Tracks become parts

- Each track with notes is one part in the app, in the file's track order. All its `voice_parts` are merged into it: their notes, each moved by its own part's `position`, sorted by start time. They are blocks of the same singer's line, so they are never separate parts.
- The part is named by `track_name`, or by its first voice part's name when the track has none, or "Track 2" by its place. Repeated names get a number ("Verse 2"). Muted tracks are kept. A `.ust` is one part named by `ProjectName`, or by the file.
- A singer sings one note at a time. Within a track, whether the notes come from one voice part or two, a note that starts before the last one ends cuts that one short; of two notes that start together, the longer is kept.
- Bars come from the time signatures (4/4 for a `.ust`). Notes are cut at bar lines and tied. Every length is written as standard values, with dots and triplets. No beams are written, as songs are often engraved without them (follow-up F.6).
- Every part carries every tempo change, and a bar the tempo changes inside also starts with the tempo it has until then: the app reads each part's times from its own directions, and takes the last tempo of a bar from any part. Only the first part shows them.
- Clef by the part's average pitch: bass clef below A3 (MIDI 57). `key` gives the key signature and the spelling of black keys.
- The phonemizer's name gives the lyrics' `xml:lang` (Japanese, Chinese, Korean, Russian, English and so on), which the app already follows. A phonemizer that names no language leaves it to the app's guess.

## Decision 4: Round hand-timed songs to sixteenths

If at least 95% of the note starts and ends lie on a 64th or a 32nd-triplet, the song was written on a grid: the few others move to the nearest 64th. Otherwise it was timed by hand, and starts and ends move to the nearest sixteenth (a note never gets shorter than one). In the Russian test song this moves note starts by 34 ms on average and 78 ms at most.

The rounded times are what is sung as well as what is shown, so the score, the current lyric and the sound agree.

Alternatives: sing the original times and show rounded ones (two scores to keep in step; the user heard both in the spike's samples and raised no objection to the rounded one, so this stays follow-up F.4); no rounding (the score is unreadable); always round to sixteenths (spoils songs written with triplets and grace-like short notes).

## Decision 5: One syllable per note

`lyrics.ts` runs per track, in this order:

1. Drop phoneme hints in brackets at the end ("love [l ah v]" is "love"; "[l ah v]" alone is sung on "ah").
2. Sound pairs from VCV and CVVC voicebanks ("a か", "- か") become the syllable ("か"). A pure transition ("a k") or an ending ("a R") holds the note before. English is left out, where the second is a word ("oh my").
3. Japanese in Latin letters becomes kana, from a table in the module (about 150 entries). It applies when the phonemizer is Japanese, or when a `.ust`'s lyrics are nearly all Japanese syllables. A lone "ん" or "n" joins the syllable before it: that syllable is written with it ("か" + "ん" is "かん") and held over both notes, so OddVoices has a vowel.
4. Chinese in Latin letters with a Chinese phonemizer is tagged as pinyin (`cmn-Latn-pinyin`, which eSpeak reads).
5. A word followed by n "+" notes is split into up to n + 1 syllables, marked begin, middle and end; notes left over hold the last one. A word with more syllables than notes has its last note divided: that note is written as several notes on the same pitch, one for each syllable left, equal in length to within 10 ticks (the finest the score can write; 10 ms at 120) and adding up to the original. So every written note has at most one syllable, and OddVoices never runs behind. The split is a small set of rules for English (vowel groups, silent "e", common endings), tested against a table of words from ordinary songs. Other languages' words over "+" notes hold the word.
6. "+~", "+*", "-" and "ー" hold the syllable. They are written as notes with no lyric element, not as "-". With nothing before them to hold, at the start or after a rest, they are sung on "ah" ("あ" in Japanese).

Alternatives for step 5: a hyphenation library (hyphenation points are where a line may break, not where syllables are sung, and it is 30 KB or more for English); OddVoices' own dictionary (it is inside the WebAssembly module, out of the reader's reach).

## Decision 6: Say what was left out, and why a file fails

The reader returns `omitted`, a list drawn from `pitch_bends`, `vibrato`, `expressions` and `audio_tracks`, holding only what the file has. An empty list gives no message. OpenUtau puts default pitch points on every note, so `pitch_bends` counts only when a bend leaves the default slide into the note or the `pitd` curve isn't flat; `vibrato` counts when a note's vibrato has a length above 0.

One function turns the list into the sentence, so the page and the agent tool say the same: "Opened with its notes and words. Not used here: vibrato and expressions." The names, in this order, are "pitch bends", "vibrato", "expressions" and "audio tracks". The page shows it above the parts, before the language and verses controls: an information icon and small secondary text, with no button (`mockups/screens.html`, 1). It stays while the song is open, scrolls with the parts, and goes with the song. It is a status message and not an alert: the text appears in a `role="status"` region that is already on the page, so screen readers hear it once.

It can't go in the top bar's status line, as this design first said: that line is one row and cut short on a phone, where it has about 160 px, and it already says how many parts are ready. That songs are sung by the app's own voices is said in the guide.

For agents, `ScoreSummary` gains an optional `import_note` with that sentence, returned by `load_score_from_url` and by `get_score` while the score is open, and absent for every other score. `SCORE_OUTPUT_SCHEMA` declares it.

Errors go through `ScoreFileError` and the existing alert above the parts, and the current score stays (`mockups/screens.html`, 2):

| Case | Message |
| --- | --- |
| Text that starts like one of the formats but can't be read | “song.ustx” looks like an OpenUtau project, but it's damaged. Save it again in OpenUtau. |
| No notes | “song.ustx” has no notes to sing. |
| Over a limit in Decision 2 | “song.ustx” is too large to open here. |

(The first message says "a UTAU song" and "UTAU" for a `.ust`.) A file cut off at a point where what is left still reads as YAML opens with the notes it has. A `.ustx` from a newer OpenUtau is read as far as its known fields go, since files grow by adding fields.

## Decision 7: Where the formats are named

The Upload button keeps its words, "Upload MusicXML", because that is what nearly every visitor has. The words, as drawn in `mockups/screens.html` (3 and 5):

| Where | Words |
| --- | --- |
| Start page, after the sentence on MusicXML, in every layout | Songs from UTAU and OpenUtau (.ust, .ustx) open too. |
| Start page, desktop's drop hint | or drop a file (.musicxml, .mxl, .ust or .ustx) anywhere on this window |
| Guide, "Get started", after the MusicXML formats | The app also opens songs from the singing editors UTAU (.ust) and OpenUtau (.ustx). Its own voices sing their notes and words. Pitch bends, vibrato and the editor's other expressions aren't used. |
| Guide, "When something goes wrong", "The file doesn't open" | For a UTAU or OpenUtau song, save it again in that program. |

The start page's sentence is in every layout because the drop hint shows on desktop only, so a phone would name the formats nowhere.

The overlay while a file is dragged over the window (desktop) changes with the release, not here: "Drop the MusicXML file to load it" becomes "Drop the file to load it" (`mockups/screens.html`, 4), which is true of every format and announces none. `load_score_from_url`'s description, `content.ts` and the skill (a new minor version) name the formats.

## Rollout

1. The readers, the lyrics and the MusicXML writer merge first, with tests, connected to nothing. Visitors see no change.
2. One PR connects them to Upload, drop and `load_score_from_url`, with the messages and browser tests. This is the release: reverting that one PR turns the feature off.
3. The user tries his own and other people's files on the live site (section 5).
4. Then the guide, the empty state, the agent pages and the skill name the formats, and issue 88 gets a reply (the user posts or approves it).

So the formats are announced only after real files have been tried on real phones.

## Viewports

No control is added or moved. Phone portrait (390 × 844) and landscape (844 × 390): the system file chooser shows .ust and .ustx files, because the input has no `accept` filter. The left-out line above the parts takes two or three rows at 390 px, one in landscape, and two at most in desktop's parts column. Desktop (1440 × 900): the same, plus drop on the window, whose hint grows by a few words. Browser scenarios upload at all three.

## What emulation can't show

- Picking .ust and .ustx files from iOS Files and Android's picker (5.1, 5.2).
- Files saved by the real UTAU on Japanese Windows and by today's OpenUtau, which may differ from the test files (5.3).
- How the songs sound (5.4).
