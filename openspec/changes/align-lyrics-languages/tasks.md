# Tasks: One way to choose lyrics languages

Each numbered section is a PR or more, and each merge and any release of the plugin needs the user's word.

## 0. The screens

- [x] 0.1 `mockups/screens.html`, clickable: the app's dialog at the three viewports in light and dark, the panel in MuseScore, and the voice's window. Get the user's approval, and record any change here and in the design.
  - Approved on Dec 28 as drawn ("Build it").

## 1. The model (no visible change)

- [x] 1.1 `src/lyricsLanguages/`: the changes, which one a syllable takes, cutting and joining places, the JSON (Decisions 1 and 4). Unit tests for each rule.
- [x] 1.2 Notes carry their bar as written, their place in it and their verse through `noteEvents`. Unit tests with repeats and verses.
- [x] 1.3 `sinsyInput` and `readScore` take languages from the model in place of `lyricsLanguageOverride` and `wordLanguageOverrides`. A failing test first: a word in a repeat, and another way through the verses. Edited lyrics keep their places' languages.

## 2. The app

- [x] 2.1 The way in: the line above the parts shows for every score with words. A failing browser scenario first: a Spanish score with the default voices.
- [x] 2.2 The dialog: words by bar, selecting, For, Sing in, Changes, Undo, Cancel and Done. Component tests, with keyboard and names.
- [x] 2.3 Open it from the part's menu, and point to it in Edit lyrics; take the three old places out. Browser scenarios at the three viewports, with axe in both schemes.
- [x] 2.4 `update_parts` and `set_score_language` keep working, and `set_bars_language` sets a passage's language. A new skill version, `npm run agent-docs`.
- [x] 2.5 The guide's "Lyrics and languages", `use.md` and the README.

## 3. MuseScore

- [x] 3.1 Try in MuseScore 4.7.8, before building on it: the panel beside the score, reading a range and a clicked lyric, `setMetaTag` through save, reopen and MusicXML export, and opening the panel by `cmd`. Record the result in Decisions 3 and 4.
- [x] 3.2 The add-on passes the languages with the score, and moves them along when bars change. The saved score gives them too. Unit tests in `playedScore.test.ts`, and a check in `plugin_test` that a passage is sung in its language.
- [x] 3.3 The panel.
- [x] 3.4 The voice's window: the languages in a line, and the button.
- [x] 3.5 The installer, the workflow's check on a Mac, the plugin's readme and design (closes musescore-voices F.2).

## 4. From MuseScore to the app

- [x] 4.1 `readScore` takes the property from a `.mscz`, a `.mscx` and a MusicXML export. Unit tests, and a try with a `.mscz` and a MusicXML export that MuseScore 4.7.8 made from the panel's choices.

## 5. Manual checks (the user)

- [ ] 5.1 iPhone, Safari and the Home Screen app: select bars and words, with the controls in reach; VoiceOver reads a word's language.
- [ ] 5.2 Mac: the panel beside a score of the user's own, with their other sounds; choices are there after saving and opening again, and in the app from the same file.
- [ ] 5.3 Android with TalkBack, if a phone is at hand.
- [ ] 5.4 Release the plugin's next version, on the user's word.

## Follow-ups

- [ ] F.1 Take choices made in the app to MuseScore: a MusicXML file to download, with the property and `xml:lang` on the words.
- [ ] F.2 Select bars on the app's drawn score.
- [ ] F.3 Guess the language of Latin-script lyrics from their words, so Spanish isn't taken for English.
