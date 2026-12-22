# Design: Sinsy in every language eSpeak NG knows

## Context

`sinsy-wasm-engine` shipped Sinsy as an English-only voice built from Sinsy-NG's eSpeak NG fork. Measurements behind this design are in `proposal.md`; the scratch scripts that made them sang a uscore per language under Node and checked the exit code, length, loudness and pitch of each note.

## Decisions

### 1. Build on stock eSpeak NG 1.52.0, not the fork

The fork's singing changes are three sample hooks in `wavegen.c`, a constant pitch, and the singer in `ecantorix.c` and `tn_fnds.c`. eSpeak NG 1.52.0 has the hooks and the constant pitch upstream (`espeak_ng_SetOutputHooks`, `espeak_ng_SetConstF0`), so only the singer moves: `ecantorix.c` registers the hooks in `sinsy_ng_Init` and speaks each note with `espeak_ng_SetConstF0` and `espeak_ng_Synthesize`; `sinsy_ng.h` declares the four `sinsy_ng_*` functions Sinsy-NG's CLI calls.

The upstream constant pitch is in whole hertz; `tn_fnds` still re-times the pulses at the note's exact frequency, so the sung pitch is unchanged (checked: the SATB soprano's notes measure the same pitches as on the fork).

Only `src/libespeak-ng`, `src/include` and `src/ucd-tools/src` are vendored (2.3 MB), pinned to tag 1.52.0 (commit 4870adfa25b1a32b4361592f1be8a40337c58d6c), with its COPYING.

- *Alternative: port Hebrew's rules into the fork.* Lost: 1.52 adds 30 languages besides Hebrew and five years of rule fixes, and the port is smaller than one language's backport.
- *Alternative: fetch eSpeak's sources in the build.* Lost: every build would need the network; vendoring matches how the fork is kept today.

### 2. One preloaded language, the rest on demand

`phondata`, `phonindex`, `phontab`, `intonations` and English stay in the module's preloaded data (about 440 KB gzipped, as today). Each other language is `espeak-ng-data/<code>_dict.gz` plus its `lang/` file, committed compiled and gzipped (all 117: 11.8 MB in the repo), served as static assets, and written into the module's file system before the part sings. The worker unzips with `DecompressionStream`, keeps fetched languages for the session, and reports a failed fetch like a failed engine download (Retry).

`src/sinsy/scripts/build-espeak-data.sh` rebuilds the data natively from the vendored version and records it in `SOURCE.txt`.

- *Alternative: preload every language.* Lost: 12 MB for everyone, 6 times today's Sinsy download.
- *Alternative: build the dictionaries in CI.* Lost: 42 MB of dictionary sources or a network fetch in every build, and a native toolchain for `npm run dev`.

### 3. How a part gets its language (chosen Dec 12, task 1.2)

The user chose one lyrics language for the score, with an override on each part, and asked for a word-by-word override where possible, since some songs are in more than one language.

- The score's language is guessed when the score is read: MusicXML's `xml:lang` on lyrics when present, then the writing system of the lyrics (Hebrew, Arabic, Cyrillic, Greek, kana, Hangul, Han, Devanagari and so on), then English. A Latin-script score in another language (Latin, Spanish, German) is guessed as English and needs one change.
- It shows in a row above the parts, "Sinsy sings the lyrics in Hebrew (guessed from the lyrics)", with a "Change lyrics language" button. The row shows only while a part is sung by Sinsy, since oddvoices sings English letters only. It is not in the top bar's More menu, as first recommended, because that menu is on desktop only.
- Each part's More actions menu has "Lyrics language", with "Hebrew, as the score" or the part's own language. Both open the same searchable list of the languages, with "Same as the score" first in a part's list.
- Changing the score's language sings again only the Sinsy parts that follow the score; a part with its own language keeps it.
- Word by word (task 5.4): Sinsy-NG reads `voice` lines anywhere in a uscore, and ecantorix speaks each note as it is read, so a switch applies to the notes after it (checked on the real engine). Each word gets its own language: an `xml:lang` other than the score's main one first; then a word written in the chosen language's writing system is sung in it, and a word in another writing system in that writing system's language, with Latin letters in English. A language known to be written one way (English, Hebrew, Russian, Japanese and the others the guess knows) says which writing system it was chosen for; any other language is taken to be chosen for the writing system most of the score's lyrics use, or the part's for a part's own language. The worker loads every language a uscore names.
- A Latin-script word in another Latin-script language (a Spanish line in an English song) can't be told from its letters, so a word's language can be changed by hand (task 5.5, the user's choice of "tap a word to pick"): Edit lyrics lists a Sinsy part's words, each with its language, and tapping one opens the language list with "Automatic (…)" first. The choice is kept by the syllable's place among the notes that start one, and wins over the word's own language in the uscore.
- eSpeak NG's Hebrew rules read a letter's shin or sin dot and dagesh before its vowel point, the reverse of Unicode's order, and spell out a letter they can't match ("Hebrew qamats"). The uscore alone takes eSpeak's order (task L.6), so the syllables shown and kept stay as Unicode has them; `he_dict` is compiled with a fallback rule for each point, so a combination its rules lack is read, not spelled.
- *Alternative: one Voice option per language under "Sinsy".* Lost: 117 options in a menu that has four today (Hick's law).

### 4. Syllables keep their own letters

`cleanSyllableForSinsy` keeps Unicode letters and marks (NFC) and drops only spaces, hyphens, digits and punctuation. English keeps today's cleaning (lower case, accents removed), so an English part's uscore does not change. Lower case stays, though since L.7 `ecantorix.c` no longer sings a capitalised syllable louder.

A melisma's later notes are sung on the held syllable's vowel as eSpeak makes it in that language, instead of the English spelling guess. (Planned as a new exported function giving the phonemes, sung back as eSpeak phoneme input such as `[[a:]]`; that input sounded different from the plain word. Built instead, in task 4.3: the uscore repeats the held syllable with slur 2, and `ecantorix.c` sings the syllable and keeps only its vowel, the loudest voiced stretch.)

## Risks / Trade-offs

- **English sounds different.** Mitigation: the user compares `english-satb-sinsy-today.wav` and `english-satb-sinsy-new.wav` before the switch merges (task 1.1). Approved 2026-12-13: the user found English fine, with some breaking on high notes (fixed later in L.4 and L.12), and said to merge.
- **Hebrew without vowel points is weak.** eSpeak reads unpointed Hebrew by rule; one-letter syllables ("ל", "ה") can come out nearly silent (5 of 16 notes in the unpointed sample). Pointed lyrics sang every note. The Voice menu's description and the README say so.
- **Large dictionaries.** Russian's is 4.7 MB gzipped; it downloads only for a Russian score, and is still far below one oddvoices voice (59 to 94 MB).
- **Pulse-search fix changes some notes.** It only changes notes that used to read past their samples or hang; English and Russian samples were byte-identical before and after it.
