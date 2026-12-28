# Proposal: One way to choose lyrics languages, in the app and in MuseScore

## Why

The user asked on Dec 28: "I want to align, then streamline and improve the language selection UI between the web-based Score Singer and the plugin. Both should support per-word selection, but we should also support defining measure ranges for language changes to be easier to make in bulk."

What there is today (main at 9905172, read in the code):

- **The app has three places.** A line above the parts (the score), a part's More actions menu (the part), and "Language of each word" in Edit lyrics (one word of one part at a time, each from a list of every language). A four-bar passage in another language takes a pick for every word, in every part.
- **The control can be missing.** The line and the menu item show only once a part is sung by Sinsy or has a word that isn't English (`wordsFollowLanguage`). A Spanish or German song is guessed as English, so with the default voices nothing on the page says so or lets the user correct it.
- **Word choices are fragile.** They are kept by a syllable's number in the order sung. A repeat needs each choice twice, and singing the score's verses another way drops them (`setScoreVerses`).
- **MuseScore has no choice at all.** The plugin guesses from the letters, so Spanish and German are sung as English (musescore-voices F.2).

## What Changes

- One **Lyrics languages** dialog in the app replaces the three places. It shows a part's words bar by bar. The user selects bars or words, says for which parts, and picks a language, with the languages already in the song one press away.
- A small **Lyrics languages** panel in MuseScore has the same words, steps and list of changes. The score itself is where the user selects.
- One model for both, in shared code: the song's language and a list of **changes**, each a place (words, bars or a whole part), the parts, the verse where there are several, and a language. The smallest place wins.
- The way in shows whenever the score has words, whatever the voice.
- In MuseScore the choices are saved in the score's own properties. The app reads them from a `.mscz` and from a MusicXML export.
- The agent tools can set a passage's language. Help, README and the plugin's readme follow.

Out of scope:

- Taking choices made in the app to MuseScore (follow-up F.1): the app doesn't write scores.
- Selecting on the app's drawn score (F.2).
- Changing the notation itself, such as writing a language as text in the score.
- Better guesses of the language of Latin-script words (F.3).

Design skills consulted: `laws-of-ux` (Hick's law: the song's languages before the list of all; Miller's law: one list of changes in place of a language under every word; Jakob's law: the second press takes in everything between, as in a date picker), `ui-consistency` (one name, "Lyrics languages", in every place), `apple-hig-ios` and `modern-web-guidance` (full-screen dialog on phones, the actions in reach at its bottom edge).

Both are drawn, and can be tried, in `mockups/screens.html`. It waits for the user's approval (task 0.1).

## Capabilities

### New Capabilities

- `lyrics-languages`: how a score's lyrics get their languages, in the app and in MuseScore.

### Modified Capabilities

- `musescore-voices`: the panel, and the languages in the voices' singing.
- `user-guide`: "Lyrics and languages" describes the dialog.
