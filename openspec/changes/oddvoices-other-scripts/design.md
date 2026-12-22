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

`src/oddvoices/ipaToXsampa.ts` maps each eSpeak phoneme (the module separates them with "|", so diphthongs and affricates arrive as units: `tʃ` to `tS`, `aɪ` to `aI`) to the nearest oddvoices phoneme, after dropping stress, length, tone digits, palatalisation and other modifier and combining marks (French nasal vowels lose their nasality). Pure vowels English lacks take the steadiest English vowel: `e`, `ɛ`, `ø`, `œ` to `E`; `o` to `oU`; `a`, `ä`, `ɑ`, `ɔ` to `A`; `y` to `i`; `ɨ` to `I`; `ɯ` to `u`. Consonants: `χ`, `ħ`, `x`, `ʕ`, `ç` to `h`; `ʁ`, `ɾ`, `ɽ`, `r` to `r`; `ɕ`, `ʂ` to `S`; `ʑ`, `ʐ` to `Z`; `ɲ` to `nj`; `ʎ` to `lj`; `ts` to `ts`; `ʔ` dropped; eSpeak's own Mandarin spellings (`s.`, `ts.`, a final `h` for aspiration) too. A symbol not in the table is dropped and returned, and the caller logs it to the console, so the part still sings.

Each syllable must come out with exactly one vowel (oddvoices counts syllables by vowels). Two vowels side by side become one of oddvoices' diphthongs where one fits (Italian "ciao" `a`+`o` to `aU`, Arabic `a`+`i` to `aI`); an unstressed close vowel before another becomes a glide (Mandarin `iɑ` to `jA`); otherwise the stressed vowel is kept and the other dropped. No vowel (Japanese "ん"), more than two vowels, or two words (eSpeak spelling a syllable out by letter names, Greek "ά" alone) gives no pronunciation, and the syllable is sent as today. A unit test runs the table over eSpeak's answers for 179 syllables in ten languages (`espeakSyllableSamples.json`) and reads each result back the way oddvoices parses `/.../`.

- *Alternative: send IPA and let oddvoices fall back.* oddvoices reads only its own X-SAMPA set.

### 3. Which syllables: every non-English syllable (the user's choice, Dec 22)

The user chose (Dec 22, "Every non-English word") between A, syllables in another writing system only, and B, every syllable whose language (`wordLanguage`) is not English. B it is: a Spanish score on an oddvoices voice sings "can-ta-mos" with Spanish vowels instead of English spelling ("kan-tuh-mohs"), and Hebrew, Russian or Japanese words get their own sounds instead of "ah".

- English syllables (language `en` or any `en-*`) are sent as written, so an English score sings exactly as today and asks for no phonemes.
- A non-English syllable whose mapping has no vowel, or every syllable when the pronunciation can't be loaded, falls back to what it gets today: as written if it has letters a to z, "ah" otherwise.
- This changes how every non-English Latin-script score sounds on oddvoices voices today; that is the point of the choice.
- *Alternative A (other writing systems only):* what L.3 asked, and leaves Latin-script scores untouched, but Spanish, Italian and German keep English spelling rules.

### 4. When the phonemes are fetched

The routing client asks for phonemes just before an oddvoices part sings (`pronouncedLyrics.ts`), only when the part has non-English syllables, and caches them per language and syllable for the session. The syllables and their languages come from the part's uscore (`syllablesOfUscore`: one per note that is not a melisma's held note), since the uscore already follows the score's language, the part's own, the user's choice for single words and edited lyrics; the lyrics are rebuilt one word per syllable, which lines up with the notes oddvoices starts (a mismatch keeps today's lyrics and is logged). The score reader stays synchronous and eSpeak-free. If the Sinsy module or dictionary fails to load, the part sings its words as today and `onPronunciationFailed` tells the app, for the card's note with Retry (task 4.2).

Because oddvoices now reads the uscore's syllables and languages, a new lyrics language sings an oddvoices part again when its words aren't English (`useGenerateAudio`, `pronunciationKey`); another uscore with the same syllables does not. A Hebrew score on oddvoices voices downloads the Sinsy module and the Hebrew dictionary when it is read.

### 5. What the card says

The note on a part whose voice is an oddvoices voice and whose words are not English (in any writing system) becomes: "This voice sings this part's words with English sounds, so some come out approximate. The Sinsy voice sings them as the language does." It keeps today's place and style at all three layouts.

## Risks / Trade-offs

- Approximate sounds: Hebrew "ח" sung as "h", Russian soft consonants hard, Mandarin without tones. That is the point of the note on the card.
- oddvoices' syllable alignment: it splits the lyrics into syllables by vowels. One vowel per X-SAMPA word keeps the words on their notes; a unit test checks it for every sample syllable.
- First oddvoices part in another writing system waits for the Sinsy module and dictionary; the loading state already covers a slow engine start.

## Manual device checks

- Listen on a phone and on desktop to a Hebrew, a Russian and a Spanish part on an oddvoices voice: words recognisable, on their notes.
- Card note readable in phone portrait, phone landscape and desktop, and with the largest text size.
