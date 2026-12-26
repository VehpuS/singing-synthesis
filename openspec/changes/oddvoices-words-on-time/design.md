# Design: OddVoices words on time

## Decision 1: Ask the engine, in its worker

`pronounce(word)` gives the phonemes the engine would sing, from its own dictionary (CMUdict) or its letter rules. `fitSyllables` runs in the worker between the request and `sing`, so it judges by what will be sung, needs no second dictionary (3.7 MB) and no round trip.

Alternatives: count vowels in the app with spelling rules (they disagree with the engine on the words that matter); change the engine to take one syllable per note (a fork of the submodule to keep up).

## Decision 2: Read whole words

A word on one note that the engine reads with one vowel is sent as written. Any other is sent as phonemes, one syllable a note:

1. The most notes in a row that spell a word of the engine's dictionary are read as that word, and cut into syllables before the consonants that English starts a syllable with, if there are as many as notes: "sta-tion" is `/steI.S@n/`. One more syllable that starts with a glide and a schwa stays on its note ("in-spired", which the dictionary gives three). Some scores mark several words as one ("way-from-home", "vi-de-o-with"), which is why it goes word by word. The same syllable again and again ("la-la") isn't a word.
2. Any other note is read by itself. If its text spells two or more syllables it is divided (Decision 3). A piece that spells one syllable is sung on one vowel: "xa-tion" ends in `S@n`, though no dictionary has it. An open syllable that the dictionary takes for initials is read by its letters ("ba"). One with no vowel gets one ("shh").

At first only words with a misread piece changed. The user's listen showed that the others were at fault too (Decision 4), and whole words are read better as well: in the user's own score, "ra-di-o" was "rah-dee-oh" and "vi-de-o" "vye-dee-oh".

A note's place in its word comes from the lyric's `<syllabic>` (`lyricNotes.ts`). In edited lyrics, unchanged syllables keep it, and a hyphen joins two. When the edited lyrics have another number of syllables than the score, they are sent as typed, as today: "station" typed for two notes still sings on both.

## Decision 3: Divide a note, holding the weight of the word

One syllable is held: the first, or the next with a full vowel after a light start ("a-way", "be-low"). The last gets half a second, about what the voices take to fade out, and any other a quarter, or an equal share when the note is short. It is what singers do, and keeps every sound of the word. The pitches stay where they were.

The last had a quarter at first, which was nearly all fade: over 40 words, it stayed within 10 dB of the syllable before for 0.12 s, and now for 0.30 s. The engine drops the dictionary's stress marks, so the choice goes by the vowels, and "be-gin" and "ma-chine" on one note hold the wrong syllable.

Alternatives: an equal split (long notes break in the middle: "fi-re"); dropping vowels to one ("heav'n" is fine, but "every" and "away" lose a syllable).

## Decision 4: One pronunciation for the whole word

The engine puts a silence around every word it is given, and air's vowels take up to 1.4 s to fade into it. So a word's syllables go in one pair of slashes, with a dot between them, which the engine passes over (it also keeps "t" and "S" of two syllables from being read as "tS"). The engine then uses its recordings of the vowel going into the next consonant.

A rest inside a word splits it: joined, the engine would go on to the next vowel in the rest.

Measured with an offline speech recognizer (PocketSphinx), asked for each consonant inside 270 split words whether it is there or left out: 62% heard before, 75% after on air (69% to 85% with short notes), 66% to 71% on cicada, 68% to 87% on quake.

## Decision 5: Even out the voices as they load

Some transitions are recorded far louder than the vowels they join: 49 of air's 675 are over twice the usual, "El" by 14 dB, "vu" by 19 dB. Joined-up words use more of them, so the "ce" of "celebration" stood out. In 47 of the 270 words the loudest note was over 8 dB above the quietest, against 27 with separate pieces. `evenLoudness` turns every frame of a transition that is over 1.5 times the median vowel down to that, once, as the worker loads the voice (about 0.1 s). None of the 270 words is over 8 dB now, and full scores no longer clip: all six parts of the user's own score did.

It changes words of one syllable too, like "the" on air, whose "D@" was 15 dB too loud.

Alternatives: changing the .voice files (60 to 90 MB each, from the engine's repository); a limiter on the part (it hears the loud note only after it starts, and pumps).
