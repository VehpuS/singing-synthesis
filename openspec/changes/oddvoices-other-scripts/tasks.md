# Tasks

All commands run in `musicxml-singer-with-oddvoices`. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint.

## 1. Approval

- [x] 1.1 The user picks which syllables get eSpeak's pronunciation (design Decision 3: A, other writing systems only, or B, every non-English syllable) and approves the card note (Decision 5); record it in `design.md` (Dec 22: B, "Every non-English word"; the card note goes ahead as written in Decision 5)

## 2. Phonemes from the Sinsy module

- [x] 2.1 `sinsy_phonemes(voice, text)` in `src/sinsy/cpp/singer/uscore.c`, exported; the smoke test checks Hebrew, Russian, Japanese, Mandarin, Greek and Spanish syllables give one stressed syllable each
- [x] 2.2 The Sinsy worker's `phonemes` request (language, syllables), loading the dictionary once as singing does; `SinsyEngineClient.phonemes`; unit tests with a stubbed module; the fake Sinsy client answers it

## 3. IPA onto oddvoices

- [x] 3.1 The IPA map (design Decision 2) and a function from IPA to one X-SAMPA word; unit tests: every symbol eSpeak gives for the sample languages' syllables (Hebrew, Russian, Japanese, Mandarin, Greek, Arabic, Spanish, Italian, German, French) maps, one vowel per word, unknown symbols dropped and logged

## 4. Lyrics for oddvoices

- [x] 4.1 The routing client fetches and caches phonemes for an oddvoices part's non-English syllables (Decision 3), builds the lyrics with X-SAMPA words, and falls back to today's lyrics (as written, or "ah" outside a to z) when loading fails; unit tests
- [x] 4.2 The card note (Decision 5) and the failure note with Retry; component tests; axe and layout checks at the three viewports (in `e2e/oddvoices-words.spec.ts`, which runs in every viewport project)
- [x] 4.3 Fast-lane scenario: a Hebrew part on an oddvoices voice asks for phonemes once and sings; a Spanish part asks for phonemes too; an English score asks for none. Full-lane scenario: it sings with sound on its notes
- [x] 4.4 Help guide, README ("How synthesis works") and agent docs (skill 1.7.0)
- [x] 4.5 The lyrics-language row shows whenever a part's words aren't English, not only while a part is sung by Sinsy, and its words say it sets how both engines pronounce them ("Sinsy sings the lyrics in" is no longer the whole story); and the agent tools let an oddvoices part's language and its words' languages be chosen (`update_parts` and `edit_lyrics` refuse them today, "English letters only"); component and agent-tool tests and the language-choice browser scenario (skill 1.7.0, with 4.4)

## 5. Manual device checks (the user)

- [x] 5.1 Listen to a Hebrew, a Russian and a Spanish part on an oddvoices voice on a phone and on desktop. Moshe, Dec 22, on his iPhone: "Air sings Hebrew and German well in my tests."

## Follow-ups

<!-- Park unrelated findings here (one line each: what, where seen, repro). -->
