# Tasks: Open UTAU and OpenUtau songs

The user approved the plan on Dec 26, with js-yaml (design Decision 2). The spike's samples passed his listening check on Dec 25 (design, "What the spike showed"), rounded timing included.

Each numbered section is one PR. Test songs are written for this repo; no one else's song goes in it.

## 0. The screens

- [x] 0.1 `mockups/screens.html` (static, tokens inlined): the five places that change, at the three viewports, in light and dark. Get the user's approval and record any change here and in the design. Sections 3 and 4 build what it shows.
  - Approved by the user as drawn, Dec 26.

## 1. From a song to MusicXML (no visible change)

- [x] 1.1 The song model and `toMusicXml.ts` (Decision 3): bars from time signatures, notes cut at bar lines and tied, dots and triplets, clef, key and spelling, tempo changes inside a note, escaped text, part names. Unit tests read the result back with `readScore`: pitches, times, words and tempo match the model; every bar adds up.
- [x] 1.2 Rounding (Decision 4). Unit tests: a song on the grid is unchanged, triplets survive, a hand-timed song gets sixteenths with no note lost and no overlap.
- [x] 1.3 `lyrics.ts` (Decision 5): brackets, sound pairs, kana, "ん", pinyin, splitting over "+", dividing the last note, holds. Unit tests: tables for kana and for 100 or so English words, and one check that every part's `noteOn` count equals its syllables.

## 2. Reading the files (no visible change)

- [x] 2.1 `readUst`: sections, rests, tempo on notes, decimal comma, `Charset=`, UTF-8 and Shift-JIS, the previous and next note sections UTAU writes for plugins. Unit tests, with a small Shift-JIS file as bytes.
- [x] 2.2 `readUstx`, with js-yaml (Decision 2): versions before and after 0.6, several parts on one track, muted and empty tracks, overlaps, what was left out, lyrics that look like numbers or booleans. Unit tests.
- [x] 2.3 Hostile and damaged input: a cut-off file, huge lengths and positions, tempo 0, a pitch out of range, deep nesting and repeated YAML aliases, a file over the limit. Each ends in a `ScoreFileError` within a second, by the bounds in Decision 2.

## 3. Open them in the app (the release)

- [x] 3.1 `openScore` recognises both formats and loads the module on demand (Decision 1); messages, the `omitted` list and its one sentence, shown above the parts, and the drag overlay's new words (Decisions 6 and 7; `mockups/screens.html`, 1, 2 and 4). Unit tests in `useSinger.test.tsx`; check in `vite build` that the reader is its own chunk and the main chunk doesn't grow by more than 1 KB.
  - The songs' reader is a chunk of 23 KB gzipped, and the main chunk grows by 0.4 KB gzipped (1.2 KB before).
- [x] 3.2 `load_score_from_url` opens both, and `ScoreSummary` and `SCORE_OUTPUT_SCHEMA` gain the optional `import_note` (Decision 6). Unit tests in `AgentTools.test.tsx`.
- [x] 3.3 Browser scenarios, fast lane: upload one of each at the three viewports, drop one on desktop, upload a damaged one with a score loaded. axe on the left-out line. Full lane: one short song sung on Air and on Sinsy, checking pitch and length as `score-audio-pipeline` does.

## 4. Say so (after 5.1 passes)

- [x] 4.1 The guide, `use.md`, the empty state (`mockups/screens.html`, 3 and 5), `content.ts`, the tool descriptions, a new skill version, `npm run agent-docs`, and "How a score is read" in the README (Decision 7).
- [ ] 4.2 Draft a reply to issue 88 for the user, and close it once he has posted or approved it.

## 5. Manual checks (the user, on the live site after section 3)

- [x] 5.1 iPhone: pick a .ustx and a .ust from Files. Neither is greyed out, and the parts appear.
  - The user, Dec 27: "Both open", with the two test songs in `e2e/fixtures/`.
- [ ] 5.1b The same in Safari and in the Home Screen app, one after the other: the report above doesn't say which of the two he used.
- [ ] 5.2 Android, Chrome: the same from the file picker.
- [ ] 5.3 A project saved by today's OpenUtau, and a .ust saved by UTAU itself (Shift-JIS). Iepre may have files to offer.
- [ ] 5.4 Listen to one English and one Japanese song on Air and on Sinsy, opened by the app itself. (The spike's samples came from a throwaway converter; this checks that the real one sounds as good.)

## Follow-ups

- [x] F.1 (Done in `oddvoices-words-on-time`.) Ordinary MusicXML has the same problem as Decision 5's step 5: a word of two syllables on one note ("heaven", "every") makes OddVoices sing its second syllable on the next note, and every later word in the part comes one note late. Checked with the live engine in the spike. The fix belongs in the oddvoices input (`generateOddVoiceJsonForSplit`), for all scores. Do it before section 3 is released, since imported English songs are split into syllables and meet the second half of it: OddVoices reads each written syllable by its dictionary or by letter rules, so "tion" is sung as "tie-on". With the live engine, every word after "sta-tion" comes one note late, and the "n't" of "did-n't" keeps its place but is almost silent. By the engine's source, up to one in seven common words has a syllable it may misread once split, in ordinary scores too.
- [ ] F.2 Air slides between pitches and doesn't reach the written pitch on notes under 0.2 s (median error 0.7 of a semitone in the spike's fast song). Look at a shorter slide for short notes.
- [ ] F.3 Pitch bends and vibrato on OddVoices voices, from `pitch`, `vibrato` and the `pitd` curve, as `setTargetFrequency` events.
- [ ] F.4 Sing hand-timed songs at their original times while the score shows rounded ones.
- [ ] F.5 Choose which tracks to load from a project with many doubled tracks (one test song has seven).
- [ ] F.6 Beams for eighths and shorter in imported songs, if the unbeamed score view proves hard to read.
- [ ] F.7 Reading a very long song is slow, for MusicXML too: 1,000 notes take 0.2 s in `readScore` and 8,000 take 2 s, since each measure looks through every note so far. It runs in the score reader worker, so the page stays usable, but a song near the 50,000-note limit would take minutes.
