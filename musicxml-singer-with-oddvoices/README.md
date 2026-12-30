# Score Singer

This app allows arrangers of choir music to generate synthesized voices based on MusicXML notation with lyrics. The app does not require a backend to run: it sings with WebAssembly engines downloaded at runtime, [Oddvoices](https://gitlab.com/oddvoices/oddvoices) by default and, for any part that chooses it, [Sinsy](https://github.com/740291272/Sinsy-NG) (Sinsy-NG with eSpeak NG).

These voices are free and made for learning notes. Paid ones sound better and pay the singers whose voices they use, so if you can afford one, please get it: see [If you can pay, pay for the singers](../README.md#if-you-can-pay-pay-for-the-singers).

## How to use the App?

The app has its own guide for people: **Help** in the top bar (or [the app with `#help`](https://vehpus.github.io/singing-synthesis/#help); `#help-<section>` opens a section, for example `#help-languages`). Its text lives in `src/help/guide.ts` and is also written into `public/use.md`. In short:

1. **Upload** a MusicXML file (.musicxml, .xml or compressed .mxl) with singing voices (notes and lyrics), or a song from UTAU (.ust) or OpenUtau (.ustx), using "Upload MusicXML" in the top bar. Each part gets a card in the part list, and the score is shown beside it on desktop (the "Score" toggle opens it on phones).
2. **Wait for the voices.** A card says "Generating…" until its audio is ready. If a part fails, its card shows why, with a "Retry" button for that part alone.
3. **Play** with the transport bar at the bottom: play and pause, stop, skip 5 s back or ahead, or drag the position slider. Space and the arrow keys work too, except while typing. All parts play together from one position.
4. **Mix** on each card: **Mute** silences the part, **Solo** plays only the soloed parts (for example, your own part), and the volume slider sets the part's level. The card's status says "Muted", "Solo" or "Silenced by solo"; on desktop and phone landscape, Mute and Solo are icon buttons, and their names are read out by screen readers. The card also shows the syllable the part sings at the current position.
5. **Change the voice** with the card's "Voice" picker; the part says "Regenerating…" and rejoins playback when its new audio is ready. The menu has two groups: "oddvoices" (air, cicada, quake) and "Sinsy" (sinsy, 119 languages, robotic, with a small download). Each part can use either engine, and they stay in time together.
6. **More actions** (the "⋮" button on each card):
   - **Edit lyrics** opens a dialog: change the words, then **Save** to regenerate the part; **Restore generated lyrics** brings back the ones taken from the score.
   - **Lyrics languages** (also above the parts) opens a dialog: the song's language, and other languages for bars or words, in every part or some.
   - **Download audio (.wav)** and **Download JSON** (the oddvoices input) save the part, named after the part, once it is ready.
   - **Copy lyrics** copies the part's lyrics.
   - **Show conversion details** shows the events sent to oddvoices, the "Sinsy input" (the part as Sinsy's score text) and debug information, each with a Copy button, which helps when reporting a conversion problem.

If the result is acceptable - great :). Otherwise, try changing the lyrics, and perhaps report the needed change as an issue if you think this can be resolved in conversion. If you're still having trouble - please report an issue with your file or add a relevant pull request with a new test.

Conversion tests (with sample MusicXML files and their source MuseScore files) can be found in `musicxml-singer-with-oddvoices/src/oddVoiceJSON/tests`.

## How to run the App?

Either use the [GitHub Pages hosted version](https://vehpus.github.io/singing-synthesis/), or `git clone`, then `npm install` and run `npm run dev`. A local version of the app should run after installing submodules and compiling the C and C++ code into WebAssembly (you may need to install some local dependencies to make this work obviously - specifically `emcc` and `cmake`). You can use the github pages action for guidance if any of the dependency installations give you trouble.

- `npm run build-oddvoices` builds the oddvoices module into `src/oddvoices/js/`; `npm run build-sinsy` builds the Sinsy module into `src/sinsy/js/` from eSpeak NG 1.52 (vendored in `src/sinsy/espeak-ng/`), Sinsy-NG's singer and the app's own uscore reader (`src/sinsy/cpp/singer/`; Emscripten only, no autotools). `dev`, `build` and `build-github-pages` run both.
- `npm run test:sinsy-smoke` builds a Node copy of the Sinsy module and checks that it sings a short score with the right length and identical bytes twice.
- The compiled eSpeak NG data is committed: `src/sinsy/espeak-ng-data/` (phonemes, every language's settings and the English dictionary, packed into the module), `src/sinsy/espeak-ng-dicts/` (the other 116 dictionaries, gzipped) and `src/sinsy/languages.json` (each eSpeak voice's name and the dictionary it reads). `src/sinsy/scripts/build-espeak-data.sh` rebuilds all three from the vendored eSpeak NG release; the dictionaries are gzipped with `-n`, so a rebuild gives the same bytes.

## How a score is read

Every way of opening a score (Upload, drop on desktop, the samples, `?sample=` links and the agent tools) goes through `useSinger().loadScore`, which shows the loading skeleton, then reads the score with `readScore`. Files from Upload and drop are first turned into MusicXML text by `openScoreFile` (`src/scoreFiles/`), by what they hold and not by their name:

- A file that starts with the zip signature (`PK\x03\x04`) is a compressed .mxl, whatever its name. Its `META-INF/container.xml` names the score (the first `rootfile` with a MusicXML media type, or none); with no usable container, the archive's only `.musicxml` or `.xml` file is the score. The .mxl code is a separate chunk, loaded only when a zip arrives.
- The zip's central directory is read by `src/scoreFiles/zip.ts`, and deflated entries are inflated with the browser's `DecompressionStream("deflate-raw")` (Chrome and Edge 103, Firefox 113, Safari 16.4 and later); older browsers get a message asking for an uncompressed export. No zip library is used.
- Inflating stops at 25 MB, whatever sizes the archive states. A damaged or unusable archive throws a `ScoreFileError`, whose message the page shows while keeping the current score.
- Text that starts with `[#VERSION]` or `[#SETTING]` is a UTAU song (.ust), and text with a line `ustx_version:` is an OpenUtau project (.ustx). Both become MusicXML in `src/scoreFiles/utau/`, a chunk of its own that holds js-yaml: each track is a part, each note has at most one syllable, and songs timed by hand are rounded to sixteenths. Pitch bends, vibrato, expressions and audio tracks are left out, and a line above the parts says which of them the song had. See the `import-utau-projects` OpenSpec change.
- Anything else is decoded as UTF-8 text, as `File.text()` does. The file chooser has no `accept` filter, because iOS greys out .mxl files when one is set.

`load_score_from_url` reads the downloaded bytes the same way (with its 5 MB download limit); `load_musicxml` takes uncompressed text only. See the `open-compressed-mxl` OpenSpec change.

The measures are then put in the order they are sung (`src/musicXmlParsing/playOrder.ts`): repeats, first and second endings, da capo, dal segno, coda and fine are followed, and a repeated passage with more verses than two is sung once for each (unless the score says how often). Each time through takes its own verse (`src/oddVoiceJSON/verses.ts`); a note that this verse has no word for holds the word before it, except in a passage where the verse has nothing for a whole measure or more, such as a refrain, which is sung with the words it has. With several verses, **Verses** above the parts (`src/components/ScoreVersesControl`) sings one of them once through, or all of them, by reading the score again. The score view stays as written. See the `sing-repeats-and-verses` OpenSpec change.

## How synthesis works (performance notes)

Each part is read from the score into two inputs (`src/oddVoiceJSON/`, `src/sinsyInput/`): the oddvoices JSON and Sinsy's score text ("uscore"). A routing client (`src/oddvoices/routingClient.ts`) sends a part to the engine its voice belongs to, so parts can mix engines.

### oddvoices

- The oddvoices C++ code is compiled with Emscripten (`src/oddvoices/cpp/Makefile`, uses `em++`) into `src/oddvoices/js/`: an ES module loader, a separate `.wasm` file (streamed and compiled while it downloads) and a `.data` file holding the pronunciation dictionary.
- The module runs in a web worker (`src/oddvoices/oddvoices.worker.ts`), so synthesis never blocks the UI. `src/oddvoices/oddvoicesClient.ts` is the promise-based API used by the app.
- Each voice file (60-95 MB) is downloaded and parsed once per page load and cached inside the module. Only the default voice (`air`) is fetched on startup; other voices are fetched the first time a part uses them.
- The pronunciation dictionary is parsed once, when the worker starts.
- OddVoices moves on by one vowel for each note it starts, and takes each piece of a split word for a word of its own, with a silence around it ("tion" as two syllables, "ce le bra tion" with hardly an "l"). So its worker first asks the engine how it reads the words, and sends each split one as a whole, a syllable a note, between slashes (`src/oddvoices/fitSyllables.ts`): "sta-tion" is `/steI.S@n/`. A note with "heaven" on it is divided. Words on one note with one vowel are sent as written.
- Some of the voices' recorded transitions are up to 19 dB louder than their vowels, enough to distort. The worker turns those down as it loads a voice (`src/oddvoices/evenLoudness.ts`).
- OddVoices reads only English spelling, so a syllable in another language (any writing system, by its Sinsy language) is sent as a pronunciation instead (`src/oddvoices/pronouncedLyrics.ts`): the Sinsy worker's eSpeak NG gives its IPA (`sinsy_phonemes` in `singer/uscore.c`), `src/oddvoices/ipaToXsampa.ts` maps that onto OddVoices' 39 English phonemes with one vowel per syllable, and OddVoices sings the X-SAMPA between slashes (`/SA/`). The syllables and languages come from the part's uscore, so every choice in "Lyrics languages" and edited lyrics all apply. English parts are sent as before and never start the Sinsy worker. Pronunciations are fetched once per session; if the worker or a dictionary can't be fetched, the part is sung as written and its card offers Retry.

### Sinsy

- Sinsy-NG's singer and eSpeak NG 1.52 are compiled with Emscripten (`src/sinsy/cpp/Makefile`) into `src/sinsy/js/`: a loader, a `.wasm` file (about 160 KB gzipped) and a `.data` file holding the English eSpeak NG data (about 440 KB gzipped). There is no separate voice file. Sinsy-NG's singer was written against its own eSpeak NG fork; eSpeak NG 1.52 has the same singing hooks upstream (`espeak_ng_SetOutputHooks`, `espeak_ng_SetConstF0`), so the singer in `src/sinsy/cpp/singer/` uses those, and eSpeak changes only where `src/sinsy/espeak-ng/SOURCE.md` says. The module's entry point reads the uscore itself (`singer/uscore.c`), so Sinsy-NG's command-line tool and its MusicXML and score code are not compiled.
- The module runs in its own web worker (`src/sinsy/sinsy.worker.ts`, logic in `sinsyEngine.ts`), started only when a part first chooses "sinsy", so it costs nothing until then. The `.wasm` and `.data` are fetched and compiled once; each part is sung in a fresh instance, so the same part always gives the same bytes.
- Sinsy sings in 119 languages (eSpeak NG's, plus their accents) and sounds robotic. The score's lyrics language is guessed when it is read (`src/sinsyInput/lyricsLanguage.ts`): the lyrics' `xml:lang`, then their writing system (Hebrew letters give Hebrew, kana Japanese), then English, since Latin letters alone don't say which language. It is the `voice` line of the part's uscore. A word in another writing system (a Hebrew word in an English song, Latin letters in a Hebrew one), or one the score tags with another `xml:lang`, gets a `voice` line of its own, and Sinsy sings it in that language. English syllables keep only the letters a to z; other languages keep every letter and accent.
- "Lyrics languages" (`src/components/LyricsLanguages/`, above the parts and in each part's menu) changes the language for the song, or for bars, words or a whole part, in every part or some and in every verse or one. The rules are in `src/lyricsLanguages/`, without React, for the MuseScore add-on to share: the smallest place that holds a word counts, and places are those of the written score, so a repeat needs one choice. A score can bring its choices with it, as MuseScore's score property `scoreSingerLanguages` (`src/lyricsLanguages/saved.ts`).
- Only English is packed into the module. The first time a part is sung in another language, the worker fetches that language's dictionary, and those of any words in other languages (`src/sinsy/sinsyDictionaries.ts`; nine in ten are under 70 KB gzipped, Russian is 4.7 MB), unzips it and writes it into each instance before singing; it is fetched once per session. A failed download fails only that part, and its Retry fetches again.
- Sinsy's score text counts time in ticks at a fixed tempo, so tempo changes are written into note lengths, and every note of a melisma carries the held syllable, marked so that the engine sings its start on the first note, only the vowel eSpeak makes for it on the held notes, and its end on the last.

## How playback works

- Every part plays through one Web Audio engine (`src/playback/engine.ts`), so all parts share one clock and one position: one transport bar plays, pauses, stops, skips 5 s and seeks the whole score (Space and the arrow keys work too, except while typing). Each part has Mute, Solo and a volume slider (`src/components/Part/PartMixer.tsx`), and shows the syllable it sings at the current position.
- The engine keeps each part's WAV as the bytes synthesis produced (`src/playback/wav.ts` reads them without copying) and turns 20 s at a time into an `AudioBuffer`, keeping 40 s scheduled ahead. All parts' chunks sit on one timeline, so they start, seek and end together. The `AudioContext` runs at the WAVs' sample rate so chunk seams fall on exact samples; if the browser refuses that rate, each part plays from one full-length buffer instead.
- Phones: the context is created and resumed inside the tap on Play, and `navigator.audioSession.type` is set to `"playback"` where the browser has it (Safari 17+), so the iPhone silent switch does not mute the preview. If the browser still refuses to start audio, the transport says "Tap play to start audio". Playback with the screen locked, lock-screen controls and phone calls are not handled (see the `multitrack-web-audio-playback` change's follow-ups).
- A part that is regenerating (lyrics or voice changed) is silent until its new audio is ready, then rejoins in step; a new upload stops playback and releases the previous score.
- `window.__playbackDiagnostics` (`src/playback/diagnostics.ts`) is a read-only view of the engine (state, position, each part's start, gain and loaded audio) used by the browser tests.

## How the layout and theme work

- **Three layouts, chosen by viewport size, never by device** (`src/layout/useLayout.ts`). Phone landscape is `(max-height: 499px) and (orientation: landscape)`, checked first. Desktop is `(min-width: 900px) and (min-height: 500px)`. Everything else is phone portrait. The shell (`src/components/AppShell`) is a grid one screen high (`100dvh`): the top bar, the content and the transport docked at the bottom. The part list scrolls on its own and the page itself never scrolls. Turning a phone switches layouts without reloading the score, stopping playback or losing a lyrics draft.

  | | Phone portrait | Phone landscape | Desktop |
  | --- | --- | --- | --- |
  | Top bar | "Singer", status, Score and Upload icons | title, status, Score and Upload buttons | title, status, Score toggle, Upload, More (About) |
  | Score | a dialog over everything but the transport, from Score | a side pane (55%) beside the parts; Expand makes it full width | beside the part column, shown by default; content at most 1440 px wide |
  | Transport | two rows: buttons and time, then the slider | one row, 56 px | one row, 72 px |
  | About | below the parts | below the parts | a dialog from More |

- **Safe areas:** `index.html` sets `viewport-fit=cover`. The top bar and the transport pad themselves with `env(safe-area-inset-*)`, so on a notched phone no control sits under the notch or the home indicator.
- **Theme tokens** live in `src/theme/tokens.ts`:
  - colour roles per scheme (`bg`, `surface`, `surfaceRaised`, `text`, `textSecondary`, `accent`, `onAccent`, `accentHover`, `accentSoft`, `border`, `divider`, `danger`, `success`, `focusRing`)
  - the score page's own colours
  - a rem type scale, an 8 px spacing unit, radii (8, 12, 16)
  - `minTarget` (44 px) and the focus ring

  `src/theme/index.ts` builds the MUI theme from them. `src/theme/contrast.ts` and the token tests check contrast (4.5:1 for text, 3:1 for control edges). Lint refuses colour literals outside `src/theme/`, so components use palette roles.
- **Colour scheme and motion follow the system.** `AppThemeProvider` follows `prefers-color-scheme` and `prefers-reduced-motion`. With reduced motion there are no transitions or ripples.
- **Loading a score:** from the moment a score is chosen (upload, drop, a sample, a `?sample=` link or an agent tool) until its parts are listed, the part list shows skeleton part cards, desktop a skeleton score column, and the transport a skeleton bar (`src/components/ScoreSkeleton`). `useSinger().loadScore` marks the read, and the score is read in a web worker (`src/scoreReading`), so a large score doesn't freeze the page; where a worker can't be used it is read on the page after a paint. The status line says "Reading “file”…", and under reduced motion the skeletons stay still (openspec/changes/score-loading-skeleton).
- **Score appearance:** the score has its own appearance control in its header: Match theme, Light page or Dark page (`src/theme/scoreAppearance.ts`). It is remembered in `localStorage`. Changing it recolours the drawn score at once, without laying it out again.
- **Empty state:** before a score is loaded, the app explains MusicXML, names the UTAU and OpenUtau formats, and offers Upload, "Try a sample score" (`public/samples/satb-short.musicxml`) and "Try a language demo": six one-part melodies sung by Sinsy in German, Hebrew, Japanese, Mandarin, Russian and Spanish (`public/samples/language-*.musicxml`, listed in `src/samples/index.ts`). The smoke test sings each demo (fixtures in `scripts/sinsy-demos/`; `UPDATE_DEMO_USCORES=1 npx vitest run src/samples` rewrites them after a change to a demo). On desktop a file can also be dropped anywhere on the window.

## How agents can use the app

The app has no server, so agents use it the way people do, in a browser tab. Several files help them find it and use
it (openspec/changes/agent-access). All of them are generated from `src/agentDocs/content.ts` and the tool
definitions, and checked in: run `npm run agent-docs` after changing either, and the agent-docs tests fail until you do.

- **The page without JavaScript:** `#root` holds a plain description of the app, its steps and links, with JSON-LD
  (`src/agentDocs/indexHtml.ts`, added at build). Crawlers and fetch tools read it; people see it only while the app loads.
- **Files under the site:** `llms.txt`, `about.md`, `use.md`, `agents.md`, `privacy.md`, `sitemap.xml`, and one
  catalog served as both `ai-catalog.json` and `ard.json` (ARD v1.0).
- **Links that open a sample:** `?sample=<id>` (for example `?sample=language-he`) opens the app with that sample
  loaded (`src/components/App/useSampleLink.ts`); `use.md` and `agents.md` list the ids.
- **An Agent Skill:** `skills/singing-synthesis/SKILL.md` at the repository root, also served at
  `public/skills/singing-synthesis/<version>/SKILL.md`. Released versions never change; change the text and raise
  `SKILL.version`. A push to `main` tags `skill-v<version>` and releases it. `npx skills add VehpuS/singing-synthesis`
  installs it; `agent-plugin/` carries it for the Claude and ChatGPT plugin directories.
- **Root files:** robots.txt and `/.well-known/` only count at the host's root, so this site publishes its pieces in
  `public/agent-root/`, and [VehpuS/VehpuS.github.io](https://github.com/VehpuS/VehpuS.github.io) joins them.
- **Tools in the page (WebMCP):** in a browser that offers `document.modelContext`, the app registers tools
  (`src/agentTools/`): load a sample or MusicXML text, read the score, change parts' voices, languages and mix, set the
  language of the song or of some bars, edit lyrics, control playback and download a part. Each acts through the page's own controls and answers once
  the page shows the result. To try them, turn on WebMCP in Chrome (`chrome://flags/#enable-webmcp-testing`), open the
  app and use DevTools → Application → WebMCP.
- **Checks:** `scripts/agent-docs/check-discovery.mjs` walks the trail an agent follows from the host's root. It runs
  in the deploy workflow before the upload and on the live host after each deploy and daily.

## How to test the App

Run `npm test`. It runs the component tests, the conversion test suite and the browser-test helpers' unit tests with Vitest.

Browser tests (Playwright, in `e2e/`; see `e2e/README.md`):

- `npm run e2e`: the fast lane, with fake synthesis (no voices or WebAssembly needed), in Chromium and WebKit at phone portrait, phone landscape and desktop sizes. Install the browsers once with `npx playwright install --with-deps chromium webkit`.
- `npm run e2e:full`: the full lane, with real synthesis on a production build. Needs the compiled module and the `air` voice; it checks for them first and says how to get what is missing.
