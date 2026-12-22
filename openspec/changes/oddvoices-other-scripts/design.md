# Design: oddvoices sings other writing systems in their own words

## Context

`readScore` (in a worker since score-loading-skeleton F.1) builds each part's oddvoices JSON and lyrics. Syllables with letters but none from a to z are replaced with "ah" there (`oddVoiceJSON`, `isNonLatinSyllable`), and `hasNonLatinLyrics` puts a note on the card. The Sinsy worker loads the Sinsy module once and a language's dictionary on first use (`sinsyDictionaries.ts`); `createRoutingClient` sends each part to the engine its voice belongs to.

## Decisions

### 1. Pronunciation from eSpeak, through the Sinsy module

The module exports `sinsy_phonemes(voice, text)`, a thin wrapper over `espeak_TextToPhonemes` with IPA output, and the Sinsy worker gets a `phonemes` request (language, syllables) that loads the dictionary as singing does and answers with one IPA string per syllable.

- *Alternative: a transliteration table per writing system in TypeScript.* No download, but one table per script (Hebrew, Cyrillic, Greek, Arabic, kana, Devanagari...), each wrong wherever spelling and sound differ (Russian unstressed "о", Hebrew without vowel points, Mandarin characters, which need a dictionary). eSpeak already knows all 141 languages.
- *Alternative: reuse Sinsy's uscore path to get phonemes.* The singer never sees phonemes; a separate export is simpler.
- Cost: an oddvoices part in another writing system downloads the Sinsy module (about 160 KB gzipped, plus 440 KB of data) and the language's dictionary (median 20 KB) once, as a Sinsy part would.

### 2. IPA onto oddvoices' 39 phonemes

A table in `src/oddvoices/` maps each IPA symbol eSpeak can give (stress, length, tone digits and palatalisation dropped) to the nearest oddvoices phoneme; affricates and diphthongs map as units first (`tʃ` to `tS`, `aɪ` to `aI`). Pure vowels English lacks take the steadiest English vowel: `e` to `E`, `o` to `oU`, `a`/`ä`/`ɑ` to `A`, `y` to `i`, `ø`/`œ` to `E`, `ɯ`/`ɨ` to `u`. Consonants: `χ`, `ħ`, `x`, `ʕ` to `h`; `ʁ`, `ɾ`, `ɽ`, `r` to `r`; `ɕ`, `ʂ` to `S`; `ʑ`, `ʐ` to `Z`; `ɲ` to `nj`; `ʔ` dropped. A symbol not in the table is dropped and logged to the debug log, so the part still sings. Each syllable must come out with exactly one vowel (oddvoices counts syllables by vowels); if it has none, it is sung on "ah" as today, and if it has more, the extra vowels are dropped.

- *Alternative: send IPA and let oddvoices fall back.* oddvoices reads only its own X-SAMPA set.

### 3. Which syllables (the user's choice)

- **A (default in this plan):** syllables in another writing system only, as L.3 asks. English letters keep oddvoices' own English reading, so an English score sings exactly as today.
- **B:** every syllable whose language (`wordLanguage`) is not English, Latin letters included, so a Spanish score on an oddvoices voice sings "can-ta-mos" with Spanish vowels instead of English spelling ("kan-tuh-mohs"). Better Spanish, Italian and German, but it changes how every non-English Latin-script score sounds on oddvoices today.

### 4. When the phonemes are fetched

The routing client asks for phonemes just before an oddvoices part sings, only when the part has such syllables, and caches them per language and syllable for the session. The score reader stays synchronous and eSpeak-free. If the Sinsy module or dictionary fails to load, the part sings on "ah" as today and the card's note says the words couldn't be pronounced, with Retry.

### 5. What the card says

The note on a part whose voice is an oddvoices voice and whose words are in another writing system becomes: "This voice sings this part's words with English sounds, so some come out approximate. The Sinsy voice sings them as the language does." It keeps today's place and style at all three layouts.

## Risks / Trade-offs

- Approximate sounds: Hebrew "ח" sung as "h", Russian soft consonants hard, Mandarin without tones. That is the point of the note on the card.
- oddvoices' syllable alignment: it splits the lyrics into syllables by vowels. One vowel per X-SAMPA word keeps the words on their notes; a unit test checks it for every sample syllable.
- First oddvoices part in another writing system waits for the Sinsy module and dictionary; the loading state already covers a slow engine start.

## Manual device checks

- Listen on a phone and on desktop to a Hebrew and a Russian part on an oddvoices voice: words recognisable, on their notes.
- Card note readable in phone portrait, phone landscape and desktop, and with the largest text size.
