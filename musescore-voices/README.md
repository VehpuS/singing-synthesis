# Score Singer in MuseScore Studio

The voices used in the app, as sounds in [MuseScore Studio](https://musescore.org/). Air, Cicada and Quake are from [OddVoices](https://gitlab.com/oddvoices/oddvoices), and Sinsy is built from [Sinsy-NG](https://github.com/740291272/Sinsy-NG) and [eSpeak NG](https://github.com/espeak-ng/espeak-ng): the voices are those projects' work. They sing a score's own lyrics as it plays. They are instrument plugins (VST3) that you choose in the mixer, beside the sounds you have. They sing your changes as you make them, and they are in the audio you export.

They are free, and they are for learning notes. For a voice that sounds better, and pays the singer behind it, see [If you can pay, pay for the singers](../README.md#if-you-can-pay-pay-for-the-singers).

## Install on a Mac

You need MuseScore Studio 4.7 or later. It works on Apple silicon and Intel.

1. Download **Score-Singer-for-MuseScore-Mac.zip** from the [newest release](https://github.com/VehpuS/singing-synthesis/releases?q=%22Score+Singer+for+MuseScore%22&expanded=true) and unzip it. Or build it (below).
2. Quit MuseScore. In Terminal, go to that folder and run:

   ```sh
   bash install-mac.sh
   ```

The files aren't signed by a registered Apple developer. The installer takes the "downloaded" mark off its own copies, so that macOS lets MuseScore load them.

To take it off again, run `bash install-mac.sh --remove`. The installer adds the voices and an add-on, and sets MuseScore to start the add-on with each score. The rest of MuseScore, Muse Sounds, Cantai and your other sounds stay as they are, and all of them can play in one score.

## Install on Linux

1. Download **Score-Singer-for-MuseScore-Linux.zip** from the [newest release](https://github.com/VehpuS/singing-synthesis/releases?q=%22Score+Singer+for+MuseScore%22&expanded=true) and unzip it. It is built on Ubuntu 24.04, for 64-bit Intel and AMD computers. On an older system, build it (below).
   The small window needs a few libraries: `sudo apt install libxcb-cursor0 libxcb-util1 libxcb-xkb1 libxkbcommon-x11-0 libpangocairo-1.0-0`.
2. Quit MuseScore. In the unzipped folder, run:

   ```sh
   mkdir -p ~/.vst3 ~/Documents/MuseScore4/Plugins
   cp -r "Score Singer" ~/.vst3/
   cp -r score-singer ~/Documents/MuseScore4/Plugins/
   ```

For each score you open, choose **Score Singer** in the **Plugins** menu.

## Use it

1. Open a score with lyrics, and the mixer (F10).
2. Click a part's sound and choose **VST3**, **Score Singer**, then **Air** (an alto), **Cicada** (a baritone), **Quake** (a bass) or **Sinsy**.
3. Press play. Changes are sung without saving.

A small window opens with the part that the voice sings, in case it isn't the right one, and whether it follows your changes (**Live**). You can close it.

If it says **From your last save**, the add-on isn't running: choose **Score Singer** in the **Plugins** menu. Turning the add-on off and on again under **Home**, **Plugins** makes that a step for each score. Running the installer again puts it back.

## Choose the languages

The language is guessed from the letters: Hebrew, Russian or Japanese lyrics are sung in their language, but Spanish or German ones as English until you choose.

1. Choose **Lyrics languages** in the **Plugins** menu, or press **Languages…** in a voice's window. A small panel opens and stays beside the score. You can give it a shortcut under **Home**, **Plugins**.
2. Press the language beside **Song sung in** to change it for the whole song.
3. For some bars, select them in the score as you do for anything else. For a word, click it. Then choose a language under **Sing in**.

A choice for bars is for the parts you selected, or for all of them. Clicking a word offers the other parts that sing it at the same time. The smallest place counts: a word's language, then its bars', then its part's, then the song's.

The panel lists the changes. Press one to select its place in the score, and its bin to remove it. It has its own **Undo**: MuseScore's Undo doesn't take a language back.

The languages are saved in the score (**File**, **Project properties**, `scoreSingerLanguages`) and add nothing to its pages. They stay with their bars when you add or delete some, and [the app](https://vehpus.github.io/singing-synthesis/) finds them in a MuseScore file or a MusicXML export.

## What it can't do yet

- Pitch bends, vibrato, slurs and breath marks are left out.
- From the last save, it keeps to the tempo marks and passes over fermatas and gradual changes of tempo.
- MuseScore's command line exports a score without its VST3 instruments, these too. Export from the **File** menu.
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

The folder to install is `build/score-singer/`, from step 2 above.

## Release it

Raise the version in `CMakeLists.txt` and write `release-notes.md`. Once that is on main and the [workflow](../.github/workflows/musescore-voices.yml) has built and tried it, the workflow makes the release.

## How it works

MuseScore gives an instrument plugin the notes and the place in the music, but no lyrics. So there are two parts:

- **The add-on** (`addon/score-singer`), a MuseScore plugin without a window, reads the open score a few milliseconds at a time and writes its notes and words to a file in the computer's temporary folder whenever they change. A second one (`addon/score-singer-start`) has it start with each score. The "Lyrics languages" panel (`languages.qml`) is beside it. Its rules are the app's own, bundled by `scripts/bundle.mjs`.
- **The plugins** (`src/`) are four small files, one for each voice (`plugin.cpp`), and a library that they share. It reads that file, or else the last saved score:
  - `score.cpp` follows the score, and `instrument.cpp` finds out which part it is for and answers MuseScore.
  - `performer.cpp` cuts a part into phrases at its rests and mixes them at the place MuseScore asks for.
  - `singers.cpp` has them sung in the background, by a process of its own, and remembers them. An edit has only its own phrase sung again.
  - `singer.cpp` is that process. It holds both engines, and runs the app's own code for lyrics, repeats and MuseScore files (`musicxml-singer-with-oddvoices/src/musescoreVoices/`) in QuickJS, so words are sung as in the app.
  - `window.cpp` is the window.

Why it is built this way is in `openspec/changes/musescore-voices/design.md`. What is in the folder, and whose it is, is in [LICENSES.md](LICENSES.md).
