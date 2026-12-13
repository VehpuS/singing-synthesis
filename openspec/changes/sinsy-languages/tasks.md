# Tasks

All commands run in `musicxml-singer-with-oddvoices` unless a path says otherwise. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint.

## 1. Approval

- [ ] 1.1 The user compares `english-satb-sinsy-today.wav` with `english-satb-sinsy-new.wav` (and the six other languages' samples) and approves moving Sinsy onto eSpeak NG 1.52; record it in `design.md`
- [x] 1.2 The user picks how a score gets its lyrics language (design Decision 3); record the choice and any change in `design.md`
  - Dec 12: one language for the score, with an override on each part, and a word-by-word override if possible (5.4).

## 2. Engine on eSpeak NG 1.52

- [x] 2.1 Vendor eSpeak NG 1.52.0's `src/libespeak-ng`, `src/include`, `src/ucd-tools/src` and COPYING under `src/sinsy/espeak-ng/`; port `ecantorix.c`, `tn_fnds.c` and `carray.c` into `src/sinsy/cpp/singer/` onto the upstream hooks, with the pulse-search fix; the Makefile builds from them; English data rebuilt by `build-espeak-data.sh` from 1.52; the smoke test passes unchanged
  - Vendored under `src/sinsy/espeak-ng/` (2.2 MB, `SOURCE.md` names the commit). The singer is in `src/sinsy/cpp/singer/`; `ecantorix-wasm.patch` is folded into it. Sinsy-NG's CLI gets the `sinsy_ng_*` declarations from `singer/sinsy_ng.h` (`-include`); its score reader is still read from `synthesize_with_sinsy/`.
  - Two more `tn_fnds.c` fixes found on the way: `copyIn()` read `pulseLocations[-1]` at a note's start, so the same note could differ between builds (the tenor of `satb-short` differed in 443 samples between two builds); fixed, the output is now the same at `-O1` and `-O2`. The fix moves the audio by -31 to -34 dB of the signal.
  - Sizes (CI's emsdk to be confirmed in CI): `.wasm` 545 KB, `.data` 828 KB (445 KB gzipped, was 423 KB). The smoke test passes unchanged; English `satb-short` matches `english-satb-sinsy-new.wav`.
- [x] 2.2 Node test: a short uscore in Hebrew, Spanish, Russian, Japanese, Mandarin and Vietnamese ("bạn") each sings to length, not silent, within a time limit
  - In `scripts/sinsy-smoke.mjs` (`npm run test:sinsy-smoke`): three half-second notes in each language's own writing, dictionary written in as the worker does; each must last 2 s, each note above -40 dB, under 5 s. All six take under 20 ms; notes are -11 to -23 dB. Without its dictionary Hebrew sings 0.25 s of silence, so the check does depend on the fetched file.

## 3. Language data on demand

- [x] 3.1 Commit every other language's compiled data, gzipped, with `SOURCE.txt`; Vite serves them as assets
  - `build-espeak-data.sh` now builds every dictionary: the preloaded data gains all 141 language files (15 KB), the 116 other dictionaries are in `src/sinsy/espeak-ng-dicts/` (11.6 MB gzipped, `gzip -n` so rebuilds are byte-identical), and `src/sinsy/languages.json` lists each language's name and dictionary (`nb` reads `no_dict`, `hyw` reads `hy_dict`). The phoneme data and `en_dict` came out byte-identical to 2.1's.
- [x] 3.2 The worker fetches, unzips and writes a language's files before singing, once per session; a failed fetch reports like a failed engine download; unit tests with a fake fetch
  - `sinsyDictionaries.ts`: the engine reads the uscore's `voice` line, fetches that language's dictionary once (lazy `import.meta.glob` URLs, one tiny chunk each) and writes it into each fresh instance. An unknown language fails the part with "Sinsy can't sing the language …" instead of eSpeak's exit. A failed download fails that part with the fetch error and its Retry fetches again; the engine itself stays up.

## 4. Part input

- [x] 4.1 `cleanSyllableForSinsy` keeps any script's letters and marks for non-English languages; English unchanged; unit tests per script
  - Other languages keep `\p{L}\p{M}` in NFC, lower-cased. Until 4.3, a melisma outside English holds the syllable's last vowel letters in alphabets that write vowels (Latin, Cyrillic, Greek: "can" gives "a", "bạn" gives "ạ") and repeats the syllable in other writing systems.
- [x] 4.2 The uscore's `voice` line comes from the score's lyrics language
  - `ScorePart.lyricsLanguage`, used for the score's uscore and for edited lyrics.
- [ ] 4.3 Melisma vowels from eSpeak's phonemes (sinsy-wasm-engine F.7)

## 5. Lyrics language

- [x] 5.1 Guess the lyrics language when the score is read (`xml:lang`, then writing system, then English); unit tests
  - `sinsyInput/lyricsLanguage.ts`, one guess for the whole score (each part gets it; 5.2 can change it per score or per part). Latin script alone says nothing, so a Spanish score without `xml:lang` is sung in English until the user changes it in 5.2.
- [x] 5.2 The control chosen in 1.2; regenerates only Sinsy parts on change; layout and axe scenarios in all three layouts
  - A row above the parts while any part is sung by Sinsy ("Sinsy sings the lyrics in Hebrew (guessed from the lyrics)", "Change lyrics language"), and "Lyrics language" in each part's More actions menu; both open `LanguageDialog`, a searchable list of the 141 eSpeak voices by name. `useGenerateAudio` now compares a Sinsy part's uscore and an oddvoices part's JSON, so a language change sings again only Sinsy parts that follow it. `e2e/sinsy-language-choice.spec.ts` runs in all three fast-lane viewports.
- [x] 5.4 A word-by-word language, for songs in more than one language: guess each word's language (`xml:lang`, writing system), switch with a `voice` line inside the uscore (Sinsy-NG's `handleUScore` already does), load every language a uscore names
  - `wordLanguage` in `sinsyInput/lyricsLanguage.ts`. A word the score tags with an `xml:lang` other than the one most lyrics carry keeps it; otherwise a word in the chosen language's writing system (or, for a language without one known, the writing system most of the lyrics use) is sung in the chosen language, and a word in another writing system in that one's language, Latin letters in English. `sinsy-smoke.mjs` checks on the real engine that Hebrew notes after `voice he` sound like Hebrew sung alone. The score's guess (5.1) now counts Latin letters too, so an English song with one Hebrew word is still guessed as English.
- [x] 5.5 Change one word's language by hand while editing lyrics, for a Latin-script word in another language (a Spanish line in an English song), which the writing system can't tell
  - The user chose "tap a word to pick". For a part sung by Sinsy, Edit lyrics lists the words under the field (spaces separate words, hyphens syllables; the score's own lyrics list each syllable), each a button of at least 44 px showing the word and its language. Tapping one opens the same language list, titled "Language of “word”", with "Automatic (Hebrew)" first, the language the word gets by itself. Choices are saved with the lyrics, by each syllable's place among the notes that start one (`ScorePart.wordLanguageOverrides`, the uscore's `wordLanguages`), so they stay when the part's or the score's language changes or the lyrics are edited; a choice past the last syllable sung is dropped, and "Restore generated lyrics" clears them. Edit lyrics keeps showing the score's syllables as written whatever was chosen. Tests: `generateUscoreForSplit.test.ts`, `readScore.test.ts`, `LyricsDialog.test.tsx`, `Part.test.tsx`, and the fast-lane `sinsy-language-choice.spec.ts` (tap the Hebrew word, pick Spanish, `es_dict` and `voice es`, axe and target sizes in both dialogs).
- [x] 5.3 The Sinsy option's description names the number of languages
  - "119 languages · robotic · small download". The count leaves out the 22 eSpeak voices that are an accent or another writing of a language (`en-US`, `cmn-Latn-pinyin`); it is a constant (`SINSY_LANGUAGE_COUNT`) so the menu doesn't bundle `languages.json`, and `oddvoicesUtils.test.ts` checks it against the list. The README's voice step says the same; its "Sinsy sings English only" line is left for 6.3.

## 6. Tests and docs

- [x] 6.1 Fast-lane scenario: a Hebrew sample score with a part on "sinsy" requests the Hebrew data once, and an English score requests none
  - `e2e/sinsy-language.spec.ts`: `satb-short` with every syllable written in Hebrew, uploaded from the test (`AppPage.uploadScoreText`); no dictionary before a part chooses Sinsy, then the bass and the tenor on "sinsy" request `he_dict` once between them, and the bass's "Edit lyrics" shows the Hebrew syllables (L.1). `satb-short` with the bass on "sinsy" requests none. The fake Sinsy now downloads the language's dictionary as the worker does (`sinsyDictionaryAssets.ts`, shared by both), so the fast lane also checks that each dictionary is served; it imports it lazily, since the browser tests import the fake in Node.
- [x] 6.2 Full-lane scenario: a part sung in Hebrew on real Sinsy has the score's length and sound in its first half second
- [x] 6.3 README and CLAUDE.md: languages, the data layout, rebuilding the data
  - The app README's "How to run the App?" describes the three committed data parts and how `build-espeak-data.sh` rebuilds them; "Sinsy" under "How synthesis works" says how the lyrics language is guessed and how a dictionary is fetched once, with sizes (median 20 KB gzipped, nine in ten under 70 KB, Russian 4.7 MB). The root `CLAUDE.md` lists the data script and says the smoke test sings six other languages.

## 7. Manual checks (the user)

- [ ] 7.1 Listen to a Hebrew score sung by Sinsy in the app on a phone

## Follow-ups

- [x] L.2 A score in a writing system other than Latin gives oddvoices empty lyrics (`readScore` on Hebrew `satb-short`: `output.lyrics` is "" but `hasNoLyrics` is false), so its oddvoices parts may sing nothing. Sing them on "ah" like a wordless part, or say so on the card. Seen while writing 6.1; it also decides whether 6.2's full-lane scenario can wait for every part.
  - Each syllable with letters but none from a to z is sung on "ah" by oddvoices, so every note still has a syllable; English syllables in the same part are kept. `hasNonLatinLyrics` puts a note on the card while the part's voice is an oddvoices voice: it sings the words on "ah", and the Sinsy voice sings them.
- [ ] L.4 Sinsy breaks up on high notes in every language. Dec 13, the user heard English "a little breaking in high pitches" and the other languages "very choppy". The soprano of `satb-short` (B4 to G5) in seven languages, then an octave lower (`sinsy-languages/pitch-check/` in the project files): silent 10 ms frames inside the notes fell from 89 to 31 in English, 135 to 12 in German, 136 to 5 in Russian, 100 to 41 in Spanish and 25 to 4 in Mandarin. Find where high notes lose their sound (eSpeak's pulses at a high constant F0, or `tn_fnds.c`'s resynthesis) and fix it.
- [ ] L.5 Spanish keeps some gaps on syllables ending in a consonant ("mos", "luz"). Find whether eSpeak gives these syllables less vowel than the note needs, and stretch the vowel to fill it. (Hebrew's gaps, 268 silent frames inside the notes, were L.6: with it fixed they fell to 38 at the soprano's pitch and 1 an octave lower.)
- [x] L.6 Hebrew sang the word "Hebrew" before its syllables (the user, Dec 13). eSpeak's Hebrew rules match a letter's marks in the order they were typed, shin or sin dot and dagesh before the vowel point, while Unicode (NFC, which `cleanSyllableForSinsy` applies) puts the vowel first: "שָׁ" is U+05E9 U+05B8 U+05C1. A letter no rule matches is spelled out by name, through English: "shin, Hebrew qamats, Hebrew shin dot".
  - `syllableForEspeak` (`src/sinsyInput`): each note line of the uscore puts a Hebrew letter's shin or sin dot first, then its dagesh, then its vowel point. Everywhere else, Edit lyrics included, the syllable keeps Unicode's order.
  - Some letters and points have no rule in either order (bet with dagesh and holam, "בֹּ"). `src/sinsy/scripts/he_rules-points.txt` gives each Hebrew point a rule of its own (a vowel its sound, dagesh, meteg and the dots nothing), which `build-espeak-data.sh` adds to eSpeak NG 1.52's `he_rules` before compiling `he_dict`. With both, the 16 sample syllables and words like "בַּבֹּקֶר", "יִשְׂרָאֵל" and "מֹשֶׁה" read right in eSpeak and none is spelled out. Other dictionaries checked the same way (es, de, ru, ja, cmn, ar, el, fr, vi, hi, uk, yi) spelled nothing out.
  - `scripts/sinsy-smoke.mjs`: the mixed-language check leaves out its first 150 ms. Sung alone, the first consonant starts at the note; after another note it starts before it, and "שָׁ" sung as "sha" is short enough for that shift to outweigh the rest.
- [ ] L.7 Syllables in Latin letters are sung about 10 dB quieter than others (smoke test: Spanish and Vietnamese notes near -22 dB, Hebrew, Russian, Japanese and Mandarin near -13). `ecantorix.c` gives a note a gain of 1.2 when its syllable starts with a capital and 0.5 otherwise, testing the first byte with `toupper`, so any syllable whose first letter isn't a to z counts as a capital. Seen while fixing L.6; check whether the parts of a mixed-language song are uneven, and give every syllable the same gain.
- [ ] L.3 Let oddvoices sing a score in another writing system in its own words, by writing each syllable in English letters (Hebrew "לָה" as "la"), so a part need not switch to Sinsy. Needs a transliteration per writing system, or eSpeak NG's phonemes mapped to oddvoices'.
- [x] L.1 "Edit lyrics" shows the oddvoices lyrics, which keep only a to z, so a Hebrew or Russian part opens with an empty field. For a part sung by Sinsy in another language, show the score's own syllables.
  - `ScorePart.sinsyScoreLyrics`: in a language other than English, the score's syllables as Sinsy sings them, joined with spaces (`scoreSyllablesForSplit`), so saving them unchanged sings the same as the score. "Edit lyrics" shows them for a part whose voice is Sinsy, until the lyrics are edited; an oddvoices voice still shows the oddvoices lyrics. "Restore generated lyrics" restores both. `ScorePart.generatedLyrics` (the lyrics as read) replaces the card's ref, which took the first edit as the generated lyrics when the score gave none.
