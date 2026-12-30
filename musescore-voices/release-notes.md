Four free singing voices as sounds in MuseScore Studio 4.7 and later: Air, Cicada and Quake from [OddVoices](https://gitlab.com/oddvoices/oddvoices), and Sinsy, built from [Sinsy-NG](https://github.com/740291272/Sinsy-NG) and [eSpeak NG](https://github.com/espeak-ng/espeak-ng). The voices are those projects' work. [Score Singer](https://vehpus.github.io/singing-synthesis/) uses them in the browser, and this brings them to MuseScore.

They sing a score's own lyrics as it plays, beside the sounds you already have. They sing your changes without a save, and they are in the audio you export.

## New in 1.1

You choose the languages your lyrics are sung in, for the song, for some bars or for single words. Select them in the score, open **Lyrics languages** in the **Plugins** menu, and pick a language. The choices are saved in your score, and [Score Singer](https://vehpus.github.io/singing-synthesis/) uses them when you open the same file.

To update, install this version over the one you have.

## On a Mac

It works on Apple silicon and Intel.

1. Download **Score-Singer-for-MuseScore-Mac.zip** below and unzip it. The files aren't signed by a registered Apple developer, so your browser may warn you about them.
2. Quit MuseScore. In Terminal, go to the unzipped folder and run `bash install-mac.sh`.
3. In MuseScore's mixer (F10), click a part's sound and choose **VST3**, **Score Singer**, then a voice.

To take it off again, run `bash install-mac.sh --remove`.

## On Linux

Download **Score-Singer-for-MuseScore-Linux.zip** below, for 64-bit Intel and AMD computers, and follow [the steps in the readme](https://github.com/VehpuS/singing-synthesis/blob/main/musescore-voices/README.md#install-on-linux).

There is no Windows version yet. The readme also says [what the voices can't do yet](https://github.com/VehpuS/singing-synthesis/blob/main/musescore-voices/README.md#what-it-cant-do-yet).

## If you can pay, pay for the singers

These voices are free, and they are for learning notes. There are paid ones that sound much better, and that pay the singers behind them: [see which](https://github.com/VehpuS/singing-synthesis#if-you-can-pay-pay-for-the-singers).
