# Singing Synthesis Projects

Sing every part of a choir score in the browser: upload a MusicXML file and each part is sung by its own synthetic voice, which you can play together, mute or solo, and download.

**Try Score Singer:** https://vehpus.github.io/singing-synthesis/ · **The app:** [`musicxml-singer-with-oddvoices`](musicxml-singer-with-oddvoices/)

- Two singing engines compiled to WebAssembly, chosen per part: [OddVoices](https://gitlab.com/oddvoices/oddvoices) (three sampled voices) and [Sinsy-NG](https://github.com/740291272/Sinsy-NG) on eSpeak NG 1.52, which sings in 119 languages from a ~0.65 MB download
- The lyrics' language is guessed from the score (`xml:lang`, then the writing system) and can be set per word for mixed-language songs; dictionaries load on demand
- Score rendering (OpenSheetMusicDisplay), one Web Audio engine for all parts (shared clock, mute, solo, volume, the syllable being sung), lyrics editing and per-part WAV download
- Fully client-side: no backend, synthesis runs in web workers, and it works on desktop and phones

**In MuseScore:** OddVoices and Sinsy as sounds in MuseScore Studio 4.7 and later, singing a score's lyrics as you write them: [`musescore-voices`](musescore-voices/)

## If you can pay, pay for the singers

These voices are free, and I hope they help you learn your part. But there are paid ones that sound much better, and that pay the singers whose voices they use. If you can afford one, please get it: it's how you support the human artists behind these voices.

- [Cantai](https://cantai.app/) is the one I use. It sings scores in MuseScore Studio, Dorico and Sibelius. [It says](https://cantai.app/faq) its singers agreed to take part, are paid for their work, and get an ongoing share of the revenue whenever their voice is used.
- [ACE Studio](https://acestudio.ai) says the singers behind its voices get royalties based on how much they are used.

Know another service that pays its singers? [Open an issue](https://github.com/VehpuS/singing-synthesis/issues) and I'll add it.

## What else is in this repo

This repo also keeps the earlier experiments that led here, described below.

## How I got here

This was done in 3 progressive projects:

### 1. Compiling sinsy (`synthesize_with_sinsy`)

[Sinsy](https://www.sinsy.jp/) - Sinsy is an HMM/DNN-based singing voice synthesis system. You can generate a singing voice sample by uploading the musical score (MusicXML) to this website.

Directly downloading the [source code](https://sinsy.sourceforge.net/) and compiling it proved challenging, and after various attempts the most consistent was I found to do so is documented in the `synthesize_with_sinsy` folder (based on https://github.com/mathigatti/RealTimeSingingSynthesizer).

### 2. Python scripts for Music XML preprocessing (`musicxml_python_helpers`)

After successfully compiling a program that could sing, I wanted to allow an a capella composer to upload a vocally complex arrangement and generate all vocal parts without directly manipulating the notes. In order to do so I created a Python script to split an a capella arrangement into it's constituent parts (i.e. SATB), voices (in cases of 'chords' in a given part) and tempo sections (since sinsy doesn't support tempo changes).

After successfully doing so, further research into open source vocal synthesis lead me to discover the [Oddvoices](https://gitlab.com/oddvoices/oddvoices) project, which is an open source singing synthesis that can be compiled into web assembly. Oddvoices supports MIDI input, as well as a proprietary JSON based input for pitch and lyrics. After considering building a music xml parsing solution into the oddvoices source code, I was encouraged in a pair programming session with [@SonOfLilit](https://github.com/SonOfLilit) to instead attempt to reverse engineer the JSON parsing schema, which while not fully documented on Oddvoices' documentation site, is easy to write and should be parsable by reading the source code and some trial and error.

Both of these adventures lead to the code in `musicxml_python_helpers`. While they work well and may be useful in other contexts, I have moved on to a completely different approach.


### 3. A Client Side WebApp for Vocal Synthesis (`musicxml-singer-with-oddvoices`)

Having successfully built a music XML parser in Python and finding the [Oddvoices](https://gitlab.com/oddvoices/oddvoices/) project, I realized I could move the parsing logic to Typescript and create a newer frontend for Oddvoices which accepts music-xml as input and generates the split audio parts.

### 4. Sinsy comes back, in the browser and in 119 languages

In December 2026 the app gained a second engine: Sinsy-NG (the project from step 1) compiled to WebAssembly with Emscripten, singing through stock eSpeak NG 1.52. Any part can switch to it from its Voice picker. It sounds more robotic than OddVoices, but it is a much smaller download and sings in every language eSpeak NG knows, including Hebrew, Japanese, Mandarin and Russian. The same release replaced the per-part audio players with one Web Audio engine that keeps all parts in step on phones, and added a responsive layout, accessible part controls and browser tests. These changes were planned as OpenSpec changes (see `openspec/`) and built with Claude Code. The app's own README covers how it all works.


## Unstructured notes for future features

- [Web Audio DAW](https://github.com/rserota/wad) - perhaps we can create a whole daw interface?

- [opensheetmusicdisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay) (use musicxml to sync tracks, maybe as a player UI).

  - Based on [verovio](https://github.com/rism-digital/verovio) - which can be used by itself

- Unroll musicxml before creating playback using [musicxml-midi](https://github.com/infojunkie/musicxml-midi/blob/main/src/xsl/unroll.xsl)
