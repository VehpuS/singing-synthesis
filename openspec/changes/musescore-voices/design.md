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

## Decision 2: one library at a time

MuseScore loads one sound library. While it runs with this one, Muse Sounds and Cantai aren't there; opened as usual, it has them again. The installer adds an app of its own that starts MuseScore with the voices, so nobody loses the sounds they have.

Two ways could put both in one window, and neither is done here:

- This library could load Muse Sounds' and pass its instruments on. That library is closed and checks what loads it, so it would need Muse Group's word that this is fine.
- MuseScore could load more than one library. That is a change to propose to MuseScore, under its contributor agreement and its policy on AI, which asks for a person who has read and understood all of it.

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

When a score uses the Muse Sounds profile, MuseScore gives each part the sound whose name matches its instrument exactly. So besides the four voices there is a sound for each part of a choir: Air (an alto) for soprano, alto and women, Cicada (a baritone) for tenor, baritone and men, Quake (a bass) for bass. Any part can be given any voice in the mixer.

## Risks

- A MuseScore release can break it without notice (Decision 1).
- The folder is about 250 MB, nearly all OddVoices' recordings.
- The Mac files are not signed by a registered Apple developer. The installer takes the "downloaded" mark off its own copies, which it says.
