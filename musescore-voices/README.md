# The singing voices in MuseScore Studio

The app's voices as sounds in [MuseScore Studio](https://musescore.org/): OddVoices (air, cicada and quake) and Sinsy sing a score's own lyrics as it plays. They are in the mixer beside MuseScore's other sounds, follow your edits, and are in the audio you export.

They are free, and they are for learning notes. For a voice that sounds better, and pays the singer behind it, see [If you can pay, pay for the singers](../README.md#if-you-can-pay-pay-for-the-singers).

## Install on a Mac

You need MuseScore Studio 4.7 or later. It works on Apple silicon and Intel.

1. Get the folder: from the latest run of the [MuseScore voices](https://github.com/VehpuS/singing-synthesis/actions/workflows/musescore-voices.yml) workflow, download **MuseScore-singing-voices-Mac** and unzip it. Or build it (below).
2. In Terminal, go to that folder and run:

   ```sh
   bash install-mac.sh
   ```

3. Quit MuseScore, then open **MuseScore with singing voices** in the Applications folder of your home folder.
4. Open a score with lyrics and press Play. A new score's voice parts get a voice each by themselves. In an older score, open the mixer and choose one under **Sound**, **MuseSounds**, **MusicXML Singer**.

To take the voices off again, run `bash install-mac.sh --remove`.

The files aren't signed by a registered Apple developer. The installer takes the "downloaded" mark off its own copies, so that macOS lets MuseScore load them.

## Muse Sounds and Cantai

MuseScore loads one sound library at a time. While it is open with these voices, Muse Sounds and Cantai aren't there. Open MuseScore by its own icon and they are back: nothing of theirs is changed.

## Linux

Build the folder, then start MuseScore with it:

```sh
MUSESAMPLER_PATH="$PWD/build/musescore-voices/libMuseSamplerCoreLib.so" mscore
```

## What they can't do yet

- The language is guessed from the letters: Hebrew, Russian or Japanese lyrics are sung in their language, but Spanish or German ones as English.
- Pitch bends, vibrato, slurs and breath marks are left out.
- There is no Windows version.

`openspec/changes/musescore-voices/tasks.md` has the list.

## Build it

You need CMake, a C++ compiler, Node, gzip and Git LFS.

```sh
git submodule update --init --recursive
git -C musicxml-singer-with-oddvoices/src/oddvoices/cpp/oddvoices lfs pull --include cmudict-0.7b
(cd musicxml-singer-with-oddvoices && npm ci)
cd musescore-voices
cmake -B build
cmake --build build -j 4
ctest --test-dir build --output-on-failure
```

The folder to install is `build/musescore-voices/`.

## How it works

MuseScore plays Muse Sounds through a C library, and loads the one that `MUSESAMPLER_PATH` names. It hands the library each part's notes, with their times, and the syllables under them.

- `src/library.cpp` has the functions that MuseScore looks up.
- `src/sampler.cpp` cuts a part into phrases at its rests and mixes them at the position MuseScore asks for.
- `src/singers.cpp` has them sung in the background, by a process of its own, and remembers them. An edit has only its own phrase sung again.
- `src/singer.cpp` is that process. It holds both engines, and runs the app's own lyrics code (`musicxml-singer-with-oddvoices/src/musescoreVoices/`) in QuickJS, so words are sung as in the app.

Why it is built this way is in `openspec/changes/musescore-voices/design.md`. What is in the folder, and whose it is, is in [LICENSES.md](LICENSES.md).
