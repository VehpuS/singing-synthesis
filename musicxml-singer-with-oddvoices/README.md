# MusicXML Singer App

This app allows arrangers of choir music to generate synthesized voices based on MusicXML notation with lyrics. The app does not require a backend to run as it uses a web assembly core that is downloaded on runtime, called [Oddvoices](https://oddvoices.org/).

## How to use the App?

Upload a music XML file with singing voices (musical notation and lyrics) and an initial version of the voices will be generated. If the result is acceptable - great :). Otherwise, try changing the lyrics, and perhaps report the needed change as an issue if you thing this can be resolved in conversion. If you're still having trouble - please report an issue with your file or add a relevant pull request with a new test.

Conversion tests (with sample MusicXML files and their source MuseScore files) can be found in `musicxml-singer-with-oddvoices/src/oddVoiceJSON/tests`.

## How to run the App?

Either use the [GitHub Pages hosted version](https://vehpus.github.io/singing-synthesis/), or `git clone`, then `npm install` and run `npm run dev`. A local version of the app should run after installing submodules and compiling the c code into Web Assembly (you may need to install some local dependencies to make this work obviously - specifically `emcc` and `cmake`). You can use the github pages action for guidance if any of the dependency installations give you trouble.

## How synthesis runs (performance notes)

- The oddvoices C++ code is compiled with Emscripten (`src/oddvoices/cpp/Makefile`, uses `em++`) into `src/oddvoices/js/`: an ES module loader, a separate `.wasm` file (streamed and compiled while it downloads) and a `.data` file holding the pronunciation dictionary.
- The module runs in a web worker (`src/oddvoices/oddvoices.worker.ts`), so synthesis never blocks the UI. `src/oddvoices/oddvoicesClient.ts` is the promise-based API used by the app.
- Each voice file (60-95 MB) is downloaded and parsed once per page load and cached inside the module. Only the default voice (`air`) is fetched on startup; other voices are fetched the first time a part uses them.
- The pronunciation dictionary is parsed once, when the worker starts.

## How playback works

- Every part plays through one Web Audio engine (`src/playback/engine.ts`), so all parts share one clock and one position: one transport bar plays, pauses, stops, skips 5 s and seeks the whole score (Space and the arrow keys work too, except while typing). Each part has Mute and Solo, and shows the syllable it sings at the current position.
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
- **Score appearance:** the score has its own appearance control in its header: Match theme, Light page or Dark page (`src/theme/scoreAppearance.ts`). It is remembered in `localStorage`. Changing it recolours the drawn score at once, without laying it out again.
- **Empty state:** before a score is loaded, the app explains MusicXML and offers Upload and "Try a sample score" (`public/samples/satb-short.musicxml`). On desktop a `.musicxml` file can also be dropped anywhere on the window.

## How to test the App

Run `npm test`. It runs the component tests, the conversion test suite and the browser-test helpers' unit tests with Vitest.

Browser tests (Playwright, in `e2e/`; see `e2e/README.md`):

- `npm run e2e`: the fast lane, with fake synthesis (no voices or WebAssembly needed), in Chromium and WebKit at phone portrait, phone landscape and desktop sizes. Install the browsers once with `npx playwright install --with-deps chromium webkit`.
- `npm run e2e:full`: the full lane, with real synthesis on a production build. Needs the compiled module and the `air` voice; it checks for them first and says how to get what is missing.
