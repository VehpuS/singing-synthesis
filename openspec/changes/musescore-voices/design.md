# Design: the voices as sounds in MuseScore

What MuseScore does was read in its source at 4.7.8 and on its main branch (Dec 27).

## Decision 1: the slot that Muse Sounds uses

MuseScore can take a sound from outside in four ways:

| Way | Lyrics reach it | Inside MuseScore |
|---|---|---|
| **Its sound library**, the slot Muse Sounds and Cantai use | Yes, each syllable with its time and hyphen | Yes: mixer, playback, export |
| A VST3 instrument | No. MuseScore sends it notes only (`framework/vst`) | Yes, but it can only sing "ah" |
| A SoundFont | No | Yes, but it can only sing "ah" |
| A MuseScore plugin that makes audio elsewhere | Yes | No: the audio isn't played or exported with the score |

So it is the sound library. MuseScore opens it as a plain C library and looks up its functions by name (`framework/musesampler/internal/libhandler.h`), all in its GPL source. Nothing in MuseScore is changed. `MUSESAMPLER_PATH` says which library to load; MuseScore has read it since 4.7. The Mac app allows libraries by other makers (`disable-library-validation` in its entitlements).

The interface is not a published one: MuseScore may change it in any release. The library exports every function that 4.7.8 and today's main branch look up, and the workflow runs it in the current release.

## Decision 2: beside Muse Sounds and Cantai

MuseScore loads one sound library. The first version took that place alone, so Muse Sounds and Cantai were gone while it was open. The user, after installing it on Dec 27: "I want additional voices, not for them to be replaced".

So this library loads the one that MuseScore would have loaded, from the same place, and adds the voices to it:

- **Whose it is:** an instrument, a track or a list belongs to one library. What belongs to the other library goes to its function of the same name with the same arguments. A sampler is the other library's until its first track names one of the voices.
- **Version:** MuseScore picks functions by version, so it is told the other library's. The voices have both the older and the newer form of each function.
- **First come, first chosen:** MuseScore gives a part the first sound that claims its kind. Muse Sounds' come first in the list, and the voices claim none while Muse Sounds is there, so scores sound as they did.
- **When it can't start** (missing, too new, or its own check says no), it is left out, the voices go on, and the log says why. Nothing is done to get past a check.

It uses only what MuseScore's GPL source shows, and copies, changes and ships nothing of Muse Group's. MuseHub's terms don't speak of another program loading the library inside MuseScore; whether Muse Group is fine with it is not known.

The clean way in the long run is for MuseScore to load more than one library. That is a change to propose to MuseScore, under its contributor agreement and its policy on AI, which asks for a person who has read and understood all of it.

The tests use a stand-in library, `tests/stand_in_library.cpp`, since Muse Sounds' own comes only through MuseHub.

## Decision 3: the app's own lyrics code

What the engines sing for a note took many fixes: split words, two syllables on a note, numbers, Hebrew points, words in another language. Rewriting that in C++ would make two versions that drift apart. Instead `src/musescoreVoices/plan.ts` turns MuseScore's notes into the app's note events and calls the same functions the app does. esbuild (which comes with Vite) bundles it into one file, and the singer runs that in QuickJS.

`evenLoudness` is the one part rewritten in C++, since it runs once, when the folder is built.

## Decision 4: a process that sings

The library itself only cuts parts into phrases, keeps them and mixes them. The engines run in a process of their own, `singer`:

- A crash in an engine must not take MuseScore and an unsaved score with it. The library starts the singer again.
- Sinsy keeps its state in static variables, so each phrase needs a fresh process, as the app gives each part a fresh WebAssembly instance.

## Decision 5: phrases

A line is cut at rests of 0.3 s or more, and each phrase is sung by itself and remembered by what it sings. An edit has only its own phrase sung again, and an undo has none. Two singers run side by side: a phrase takes about a hundredth of its length.

Notes of a chord are sung as lines of their own, the highest first, as the app does. Dynamics change the loudness only.

## Decision 6: a voice for each part

Without Muse Sounds (Decision 2), a new score's parts should get voices that suit them. When a score uses the Muse Sounds profile, MuseScore gives each part the sound whose name matches its instrument exactly. So besides the four voices there is a sound for each part of a choir: Air (an alto) for soprano, alto and women, Cicada (a baritone) for tenor, baritone and men, Quake (a bass) for bass. Any part can be given any voice in the mixer.

## Risks

- Muse Sounds and Cantai beside the voices are tried only on the user's Mac (task 2.4). A MuseHub update can change how its library behaves.
- A MuseScore release can break it without notice (Decision 1).
- The folder is about 250 MB, nearly all OddVoices' recordings.
- The Mac files are not signed by a registered Apple developer. The installer takes the "downloaded" mark off its own copies, which it says.
