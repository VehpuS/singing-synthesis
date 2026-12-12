# Proposal: Sinsy sings in every language eSpeak NG knows

## Why

The Sinsy voice is English only: its eSpeak NG is Sinsy-NG's fork of 1.49.3-dev, and a uscore syllable keeps only the letters a to z. The user asked for "as many languages as possible, not just Hebrew".

Measured on 2026-12-12 (Node builds of the module, every compiled dictionary):

- The fork already has 87 compiled languages. 28 of 31 sang a phrase in their own script; Hebrew is missing, Mandarin needs the voice name `cmn`, and Vietnamese hung on the heavy tone ("bạn").
- Stock eSpeak NG 1.52.0 now carries the two hooks Sinsy-NG's fork added: `espeak_ng_SetOutputHooks` (every voiced, unvoiced and silent sample) and `espeak_ng_SetConstF0`. Sinsy-NG's singer (`ecantorix.c`, `tn_fnds.c`) ports onto it without patching eSpeak at all. That port, built to WebAssembly, sang with all 141 of 1.52's voices (117 dictionaries), including Hebrew.
- The Vietnamese hang is in `tn_fnds.c`'s pulse search (a window with no positive sample never moves on), not in eSpeak; a two-line guard fixes it.
- English sounds different on 1.52 (eSpeak's phoneme data changed): same pitches and timing, different vowels. The user listens to both before the engine moves (task 1.1).

## What Changes

- The Sinsy module is built from stock eSpeak NG 1.52.0 sources (vendored, GPL v3 like the fork) plus Sinsy-NG's singer, ported onto the upstream hooks, with the pulse-search fix. `synthesize_with_sinsy/` stays as the research copy.
- English data stays preloaded. Every other language's dictionary (and its `lang/` file) is a separate, gzipped file fetched the first time a part sings in that language. Most are 5 to 40 KB; the largest are Russian 4.7 MB, Faroese 3.0 MB, Mandarin 540 KB and Luxembourgish 420 KB.
- The uscore keeps each syllable's own letters and marks (accents, niqqud, any script), names the language on its `voice` line, and holds a melisma on a vowel taken from eSpeak's phonemes instead of the English spelling (follow-up F.7).
- Each score gets a lyrics language, guessed from the score and changeable (design Decision 3, pending the user's choice).
- The Sinsy option's description changes from "English only" to the number of languages.

Out of scope:

- Edit lyrics reaching Sinsy parts (follow-up F.8 of sinsy-wasm-engine, its own change).
- Right-to-left display changes in the lyrics dialogs.
- MBROLA voices and eSpeak's voice variants.

## Capabilities

### Modified Capabilities

- `synthesis-engines`: the Sinsy engine sings in the score's lyrics language and downloads that language's data only when used.
