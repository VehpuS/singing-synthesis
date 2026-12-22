# Proposal: oddvoices sings other writing systems in their own words

## Why

The user asked (Dec 22) to go on with the remaining Sinsy follow-ups, of which this is sinsy-languages L.3: "Let oddvoices sing a score in another writing system in its own words, by writing each syllable in English letters (Hebrew "לָה" as "la"), so a part need not switch to Sinsy."

Today an oddvoices voice reads English spelling only. A syllable with letters but none from a to z (Hebrew, Russian, Japanese, Greek, Arabic...) is sung on "ah", and the part's card says "This voice reads only English letters, so it sings this part's words on "ah". The Sinsy voice sings them." (sinsy-languages L.2). Sinsy sings 141 languages, but it is the robotic formant voice; the oddvoices voices are the app's natural-sounding ones, and a singer rehearsing a Hebrew piece may well prefer one of them singing approximate words to Sinsy singing exact ones.

oddvoices already takes pronunciations directly: a word written in X-SAMPA between slashes (`/SAlom/`) is sung as written, over its own set of 39 English phonemes (oddvoices `docs/usage.md`). The app already has a pronouncer for every language the score can be in: eSpeak NG in the Sinsy module. A prototype export of `espeak_TextToPhonemes` from the module gave, for example, Hebrew "שָׁ" = `ʃˈa`, "לוֹם" = `lˈom`, "חַג" = `χˈaɡ`, Russian "сня" = `sʲnʲˈɑ`, Japanese "しゃ" = `ɕˈä`, Mandarin "好" = `χˈɑu2`, Greek "λη" = `lˈi`, each one syllable, in a few milliseconds.

## What Changes

- The Sinsy module exports a second function that gives eSpeak's IPA for a syllable in a language, and the Sinsy worker answers a new `phonemes` request with it (the same module and dictionary download as singing).
- A table maps eSpeak's IPA onto oddvoices' phonemes (nearest sound: `χ` and `ħ` to `h`, `x` to `h`, `ʁ` to `r`, `y` to `i`, palatalisation and tone marks dropped...), so each syllable becomes one X-SAMPA word between slashes with one vowel.
- When an oddvoices voice sings a part whose syllables are in another writing system, the app first asks the Sinsy worker for those syllables' phonemes, then sends oddvoices the lyrics with each such syllable as its X-SAMPA word instead of "ah". English syllables in the same part are sent as today.
- The part card's note changes to say the voice sings the words with English sounds, and the Help guide says so too.
- Tests: unit tests for the IPA map (every symbol eSpeak gives for the app's sample languages maps, each result has exactly one vowel), the lyrics builder, the worker request; the smoke test checks the export; a fast-lane scenario that a Hebrew part on an oddvoices voice asks for phonemes and sings; a full-lane one that it sings with sound.

Out of scope:

- Languages written in Latin letters (Spanish, German, Italian...): oddvoices reads them with English spelling today. The same path could send their phonemes too; that is design Decision 3, the user's choice.
- Changing oddvoices itself or its voices (no new phonemes).
- Showing the X-SAMPA in "Edit lyrics" (it keeps showing the score's own syllables).
- A hand-written transliteration per writing system (design Decision 1 explains why not).

Design skills consulted: `laws-of-ux` (Tesler's law: the app does the transliteration, not the singer; the card note keeps the system status visible), `ui-consistency` (the card note keeps its place and style), `modern-web-guidance` (the work stays in the existing Sinsy worker; no new library).

## Capabilities

### Modified Capabilities

- `synthesis-engines`: oddvoices voices sing other writing systems through eSpeak's phonemes.
