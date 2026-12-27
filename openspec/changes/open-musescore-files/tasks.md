# Tasks: Open MuseScore files

Each numbered section is one PR, and each merge needs the user's word. Test scores in the repo are the pairs already in `src/oddVoiceJSON/tests` and small ones written for this change; no one else's score goes in it, and none of the user's own.

## 0. The screens

- [x] 0.1 `mockups/screens.html` (static, tokens inlined): the new name and the three places that change, at the three viewports, in light and dark. Get the user's approval, with his choice of the button's words (Decision 7), and record any change here and in the design. Sections 2 and 4 build what it shows.
  - Approved on Dec 27 as drawn, with "Upload score", the name Score Singer and the phone's status under the name ("Merge and build").

## 1. From a MuseScore score to MusicXML (no visible change)

- [x] 1.1 `src/scoreFiles/museScore/`: the score's parts, staves, bars and voices; notes, rests, dots, tuplets, chords, ties, grace notes before and after, mid-bar positions (Decision 4). Unit tests on small `.mscx` texts, one for each format from 3.01 to 4.70 where the elements differ, read back with `readScore`.
- [x] 1.2 Words: every verse, syllables, hold lines, Hebrew with vowel points, joined syllables written as MuseScore's export writes them. Unit tests.
- [x] 1.3 Order and time: repeats with their counts, endings, D.C., D.S., coda and fine, tempo marks (hidden, mid-note, "a tempo", "Tempo I"), short and long bars, local time signatures, repeat signs written out, ottavas. Unit tests, some through `readPlayOrder`.
- [x] 1.4 Looks: clefs, key signatures and spelling, beams, title, part names, percussion as unpitched, cue notes (Decision 5). Unit tests.
- [x] 1.5 The checks and the messages (Decision 6): damaged, old, newer, no notes, over the limit (unpacked from a `.mscz`, and as a plain `.mscx`, before parsing), a DOCTYPE, deep nesting, a bar that doesn't add up, a note element the reader doesn't know. Each ends in a `ScoreFileError` within a second.
- [x] 1.6 Against MuseScore itself: for each pair in `src/oddVoiceJSON/tests`, `readScore` gives the same parts, notes, times and words from the `.mscz` as from the `.musicxml`. A script (`scripts/compare-musescore.mjs`, not run on CI) does the same over a local copy of the OpenScore Lieder corpus and prints what differs; record its result here, with the time the largest song takes in a browser slowed four times.
  - Dec 27, with `--shown-tempos`: all 1,462 songs of the corpus open. 267 of them were exported to compare: 263 are the same in every voice (3,074 of 3,100 voices). The other four are the export's: two songs have a joined syllable that it writes as the word "lyricsElision" or as a character no font shows, and two have a hidden and a shown tempo mark at one place, where it keeps the shown one and MuseScore plays the last. All 10 pairs in `src/oddVoiceJSON/tests` are the same. The largest song (1.2 MB of MusicXML) takes 1.4 s in Chromium slowed four times, 0.3 s at full speed. Minified and gzipped, the reader with the zip reader is 10.9 KB.

## 2. Open them in the app (the release)

- [x] 2.1 `openScore` recognises `.mscz` and `.mscx` and loads the module on demand (Decision 1), with the messages. An .mxl still opens as before. Unit tests in `openScore.test.ts` and `useSinger.test.tsx`; check in `vite build` that the reader is its own chunk of at most 12 KB gzipped, and the main chunk doesn't grow by more than 1 KB.
  - The reader is a chunk of its own of 9.5 KB gzipped, loaded only for a MuseScore file. The main chunk is the same size as before.
- [x] 2.2 `load_score_from_url` opens both. Unit tests in `AgentTools.test.tsx`.
- [x] 2.3 Browser scenarios, fast lane: upload a `.mscz` at the three viewports, drop one on desktop, upload a damaged and an old one with a score loaded. Full lane: one short score sung on Air and on Sinsy, checking pitch and length as `score-audio-pipeline` does.

## 3. Manual checks (the user, on the live site after section 2)

- [ ] 3.1 iPhone: pick a `.mscz` from Files, in Safari and in the Home Screen app. It isn't greyed out, and the parts appear.
- [ ] 3.2 Android, Chrome: the same from the file picker.
- [ ] 3.3 One of the user's own scores saved by MuseScore 4.7, as `.mscz` and as its MusicXML export: both open with the same parts, words and length. (The score stays out of the repo.)
- [ ] 3.4 Listen to a score with words in English and one in Hebrew, opened from `.mscz`.

## 4. Say so (after 3.1 and 3.3 pass)

- [ ] 4.1 The start page and its button, the icon button's name, the guide, `use.md`, `content.ts`, the tool descriptions, a new skill version, `npm run agent-docs`, and "How a score is read" in the README (Decision 7; `mockups/screens.html`, 2 and 4).
- [ ] 4.2 Draft new words for the Product Hunt page; the user approves them before they are saved.

## 5. The name: Score Singer (a PR of its own, before or beside section 1)

- [x] 5.1 `APP_NAME` is "Score Singer" and every component, `vite.config.ts` and the guide take it from there; `.env.*`, `index.html` and `og-image.svg` (rendered again to PNG) say the same. About's first sentence and the descriptions as in Decision 8. Unit tests, with one that fails when the old name appears in `src/` or `index.html` outside the places Decision 8 lists.
- [x] 5.2 The top bar in phone portrait: the whole name, and the status under it (Decision 8; `mockups/screens.html`, 1). Unit tests; browser checks at 320, 360 and 390 px, and at 390 px with text at 200%: the name isn't cut, nothing overflows, and the bar stays 56 px at the normal text size.
- [x] 5.3 The agent pages, catalogs, JSON-LD with `alternateName`, a new skill version, the plugin's display name (`npm run agent-docs`), both READMEs and the release notes in `publish-agent-skill.yml`. Ids, the address and released skill versions stay. Browser tests that look for the name follow.
- [x] 5.4 After the deploy: the live page's title, link preview, About and `llms.txt` say Score Singer, and the plugin installed under its old id updates.
  - Dec 27, on the live version b26754a: the title, link preview and its picture, top bar, About, `llms.txt` and `about.md` say Score Singer. The homepage's own `llms.txt` and skills index follow with its nightly rebuild. The plugin's update under its old id wasn't tried.
- [ ] 5.5 (the user) The name on a real phone, in the browser and in an app already on the Home Screen. Then, each on his word: Product Hunt, the launch pictures and video, his profile README and his homepage.

## Follow-ups

- [ ] F.1 Two syllables joined on one note ("re‿au"): the app sings only the first, in ordinary MusicXML too. `oddVoiceJSON` reads a lyric's first `<text>` and skips what follows its `<elision>`. Seen in two of the test songs.
- [ ] F.2 A tempo written as a `<sound tempo="…"/>` of its own in a measure, outside a `<direction>`, is ignored, so the score is sung at 120 or at the tempo before. MuseScore 4.6 and later export hidden tempo marks this way. Seen in the test's MusicXML files: one song marked 240 is sung at 120. Worth fixing on its own, before or beside this change, since it affects MusicXML uploads today.
- [ ] F.3 Notes marked not to play (small cue notes, in 412 of the 1,462 test songs) are sung like any other, as from MusicXML: the app doesn't look at `<cue>`. In a vocal line they become an extra "chord 2 of 2" part.
- [ ] F.4 The app doesn't read `<transpose>`, so a transposing instrument's part from MusicXML is sung at its written pitch.
- [ ] F.5 Gradual tempo changes (rit., accel.), which MuseScore 4 stores with a length and a factor; in 78 of the test songs.
- [ ] F.6 Notice a new MuseScore format early: a scheduled check of the version number in MuseScore's latest release that opens an issue when it passes the newest one tested.
- [ ] F.7 Reading a score writes every note to the browser's console: over 800 MB of text for 76 readings of 38 scores in Node. It slows reading down; the lines could go behind a debug switch.
- [ ] F.10 The score view stays blank, with no message, when the drawing library fails on a score. It should say that the score can't be shown and that it can still be sung. Seen while building section 2, on a hidden tempo mark that is now written another way.
- [ ] F.8 Files from MuseScore 2 (format 2.06), if people have them.
- [ ] F.9 `.agents/skills` still say MusicXML Singer. PR 142 rewrites those files, so rename them (and its `docs/design-context.md`) once it is merged.
