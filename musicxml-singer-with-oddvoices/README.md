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

## How to test the App

Run `npm test`. It runs the component tests, the conversion test suite and the browser-test helpers' unit tests with Vitest.

Browser tests (Playwright, in `e2e/`; see `e2e/README.md`):

- `npm run e2e`: the fast lane, with fake synthesis (no voices or WebAssembly needed), in Chromium and WebKit at phone portrait, phone landscape and desktop sizes. Install the browsers once with `npx playwright install --with-deps chromium webkit`.
- `npm run e2e:full`: the full lane, with real synthesis on a production build. Needs the compiled module and the `air` voice; it checks for them first and says how to get what is missing.
