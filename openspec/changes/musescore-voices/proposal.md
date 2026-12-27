# Proposal: the voices as a sound in MuseScore

## Why

Asked for by the user on Dec 27: "integrate both voices as instrument sounds that can run natively in MuseScore". Today a score has to leave MuseScore to be sung: it is exported, opened in the app, and exported again after each change. "Both voices" is read as both engines, OddVoices (air, cicada, quake) and Sinsy.

## What Changes

- Four VST3 instruments for MuseScore Studio 4.7 and later, in a new folder `musescore-voices/`: Air, Cicada, Quake and Sinsy, under "Score Singer". They are chosen in the mixer beside every other sound, sing the score's own lyrics as it plays, and are in exported audio.
- A small MuseScore add-on that hands them the open score, so changes are heard without saving. It starts with each score.
- The words are prepared by the app's own code, so a score sounds the same in MuseScore and in the app: split words, numbers, other languages, repeats.
- An installer for the Mac that adds them, sets the add-on to start by itself, and changes nothing else.
- A workflow that builds and tests it on the Mac (Apple silicon and Intel) and Linux, and has MuseScore on a Mac load it.

Out of scope: Windows (follow-up F.1), pitch bends and vibrato.

## Capabilities

### New Capabilities

- `musescore-voices`: the singing voices as a MuseScore sound.

## Impact

- New `musescore-voices/` (C++ and CMake), with QuickJS and Steinberg's VST 3 SDK as submodules.
- New `src/musescoreVoices/` in the app, which the app itself doesn't load. It uses the app's MuseScore reader (`open-musescore-files`). Nothing in the app changes.
