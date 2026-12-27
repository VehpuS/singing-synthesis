# Proposal: the voices as sounds in MuseScore

## Why

Asked for by the user on Dec 27: "integrate both voices as instrument sounds that can run natively in MuseScore". Today a score has to leave MuseScore to be sung: it is exported, opened in the app, and exported again after each change. "Both voices" is read as both engines, OddVoices (air, cicada, quake) and Sinsy.

## What Changes

- A sound library for MuseScore Studio 4.7 and later, in a new folder `musescore-voices/`. The voices are in the mixer beside MuseScore's other sounds, sing the score's own lyrics as it plays, follow edits, and are in exported audio.
- The words are prepared by the app's own code, so a score sounds the same in MuseScore and in the app: split words, numbers, other languages.
- They are added to the sounds that are there: Muse Sounds and Cantai stay in the mixer beside them (Decision 2).
- An installer for the Mac that adds an app, "MuseScore with singing voices", and leaves MuseScore and Muse Sounds as they are.
- A workflow that builds it for the Mac (Apple silicon and Intel) and Linux, has it sing, and has MuseScore on a Mac export a score with it.

Out of scope: Windows (follow-up F.1), pitch bends and vibrato.

## Capabilities

### New Capabilities

- `musescore-voices`: the singing voices as MuseScore sounds.

## Impact

- New `musescore-voices/` (C++ and CMake), with QuickJS as a submodule.
- New `src/musescoreVoices/` in the app, which the app itself doesn't load. Nothing in the app changes.
