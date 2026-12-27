# Score Singer in MuseScore Studio

The app's voices as a sound in [MuseScore Studio](https://musescore.org/): OddVoices (air, cicada and quake) and Sinsy sing a score's own lyrics as it plays. It is an instrument plugin (VST3) that you choose in the mixer, beside the sounds you have. It sings your changes as you make them, and it is in the audio you export.

It is free, and it is for learning notes. For a voice that sounds better, and pays the singer behind it, see [If you can pay, pay for the singers](../README.md#if-you-can-pay-pay-for-the-singers).

## Install on a Mac

You need MuseScore Studio 4.7 or later. It works on Apple silicon and Intel.

1. Get the folder: from the latest run of the [Score Singer in MuseScore](https://github.com/VehpuS/singing-synthesis/actions/workflows/musescore-voices.yml) workflow, download **Score-Singer-for-MuseScore-Mac** and unzip it. Or build it (below).
2. Quit MuseScore. In Terminal, go to that folder and run:

   ```sh
   bash install-mac.sh
   ```

3. Open MuseScore. Under **Home**, **Plugins**, choose **Score Singer** and **Enable**. That is once only.

The files aren't signed by a registered Apple developer. The installer takes the "downloaded" mark off its own copies, so that macOS lets MuseScore load them.

To take it off again, run `bash install-mac.sh --remove`. The installer adds only the plugin and the add-on: MuseScore, Muse Sounds, Cantai and your other sounds stay as they are, and all of them can play in one score.

## Use it

1. Open a score with lyrics, and the mixer (F10).
2. Click a part's sound and choose **VST3**, **Score Singer**, **Score Singer**. Its window opens, with the part it sings and a voice for its range. Change either there. Click the sound's name to open the window again.
3. In the **Plugins** menu, choose **Score Singer**. The window then says **Live**, and you hear each change without saving.

Step 3 is once for each score you open: MuseScore has no way for an add-on to start by itself. Without it, Score Singer sings the score as you last saved it, and the window says so.

## What it can't do yet

- The language is guessed from the letters: Hebrew, Russian or Japanese lyrics are sung in their language, but Spanish or German ones as English.
- Pitch bends, vibrato, slurs and breath marks are left out.
- From the last save (without step 3), it keeps to the tempo marks and passes over fermatas and gradual changes of tempo.
- MuseScore's command line exports a score without its VST3 instruments, this one too. Export from the **File** menu.
- There is no Windows version.

`openspec/changes/musescore-voices/tasks.md` has the list.

## Build it

You need CMake, a C++ compiler, Node, gzip, zlib and Git LFS. On Linux you also need the packages that the [workflow](../.github/workflows/musescore-voices.yml) installs, for the window.

```sh
git submodule update --init --recursive
git -C musicxml-singer-with-oddvoices/src/oddvoices/cpp/oddvoices lfs pull --include cmudict-0.7b
(cd musicxml-singer-with-oddvoices && npm ci)
cd musescore-voices
cmake -B build
cmake --build build -j 4
ctest --test-dir build --output-on-failure
```

The folder to install is `build/score-singer/`. On Linux, copy `Score Singer.vst3` to `~/.vst3/` and `score-singer/` to `~/Documents/MuseScore4/Plugins/`.

## How it works

MuseScore gives an instrument plugin the notes and the place in the music, but no lyrics. So there are two parts:

- **The add-on** (`addon/score-singer`), a MuseScore plugin without a window, reads the open score a few milliseconds at a time and writes its notes and words to a file in the computer's temporary folder whenever they change.
- **The plugin** (`src/`) reads that file, or else the last saved score:
  - `score.cpp` follows the score, and `instrument.cpp` finds out which part it is for and answers MuseScore.
  - `performer.cpp` cuts a part into phrases at its rests and mixes them at the place MuseScore asks for.
  - `singers.cpp` has them sung in the background, by a process of its own, and remembers them. An edit has only its own phrase sung again.
  - `singer.cpp` is that process. It holds both engines, and runs the app's own code for lyrics, repeats and MuseScore files (`musicxml-singer-with-oddvoices/src/musescoreVoices/`) in QuickJS, so words are sung as in the app.
  - `window.cpp` is the window.

Why it is built this way is in `openspec/changes/musescore-voices/design.md`. What is in the folder, and whose it is, is in [LICENSES.md](LICENSES.md).
