# Tasks

All commands run in `musicxml-singer-with-oddvoices`. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint. Use the `design-audit`, `laws-of-ux` and `modern-web-guidance` skills for each UI slice.

## 1. Baseline and approval

- [x] 1.1 Capture the current app (e2e mode) at 390 × 844, 844 × 390, 1440 × 900 in light and dark, empty / generating / ready / score-open states, into `openspec/changes/responsive-layout-and-design-tokens/baseline/`; verify the screenshots exist and list the visible problems in this task
  - 24 full-page screenshots, `baseline/<viewport>-<light|dark>-<state>.png`, taken by `baseline/capture.cjs` (how to run it is in its header) from the full-lane build (`dist-e2e`, real synthesis) with `satb-short.musicxml`. The generating state holds the synthesis worker's replies so the in-progress UI stays on screen.
  - Visible problems:
    - Phone portrait is laid out 559 px wide on a 390 px screen, so the browser zooms the whole page out to about 70%: text, the 44 px targets and the score all render smaller than intended (the cause of F.2). Cause: `index.css` sets `body { display: flex; place-items: center }`, so `#root` takes its content's max-content width; `#root` padding (2rem), the `Paper` margin and padding add about 120 px of gutters on top.
    - Dark scheme only darkens the page behind the card (`#242424` from `index.css`); the card, parts and score stay in MUI's light theme, a white slab on dark grey. In light scheme it is white on white with a faint shadow. No theme follows `prefers-color-scheme`.
    - Empty state: the only thing on screen besides About and the licence is a disabled accordion row, "Upload a MusicXML file to view it here." (disabled opacity, about 2.3:1), and an "Upload file" button with no explanation of what the app does; on desktop and in dark mode it floats vertically centred in a dark field.
    - Status lives in two places: the score accordion's summary ("Loading voices…", "Generating audio…") and the transport ("Audio is being generated…"); each part also shows "Generating audio output...".
    - Score: a 300 px box inside an accordion above the controls. In phone landscape (390 px tall) the open score plus the sticky toolbar leave almost no room for parts; in portrait it shows one system cut mid-staff; on desktop it is 800 px wide in a 1440 px window with wide empty gutters.
    - Transport is at the top (sticky toolbar, `top: 50`) sharing a row with Upload; in portrait Upload takes its own line above it. Not docked at the bottom.
    - Upload button is 37 px tall (below 44 px).
    - Part cards: chips and the voice select wrap onto two rows at 390 px and the select (56 px) does not line up with the chips; three accordions per part (Lyrics, Events, Debug Info) make four parts about 1,400 px of scrolling (card anatomy is `accessible-part-mixer-controls`' scope).
    - Licence footer: 12 px text; links `#646cff` on white are 4.09:1 (below 4.5:1).
    - Desktop: the 800 px card leaves 320 px empty on each side at 1440 px.
- [x] 1.2 Build `mockups/layouts.html` (static, tokens inlined) for the three layouts in empty, generating, ready and playing states, light and dark; get the user's approval of the arrangement table in `design.md` Decision 2 and record changes there
  - Built: `mockups/layouts.html` (also published as a private page for review). Switches for state, scheme, score page (Match theme, Light page, Dark page) and score open or closed on phones; the three frames follow `design.md` Decision 2.
  - One proposed change to the table: in phone portrait the score dialog covers everything except the transport, so playback stays controllable while reading. Approved by the user as shown ("Build it as shown", 2026-12-11), this change included; recorded in `design.md` Decision 2.

## 2. Tokens and theme

- [x] 2.1 `src/theme/tokens.ts` and `src/theme/index.ts` (palette per scheme, typography in rem, spacing, radii, component defaults incl. 44 px `IconButton`, focus-visible ring); unit test that every text/background token pair meets 4.5:1 and icon/border pairs 3:1 in both schemes
  - `tokens.ts`: the Nocturne neutral and accent ramps unchanged, semantic roles per scheme (`bg`, `surface`, `surfaceRaised`, `text`, `textSecondary`, `accent`, `onAccent`, `accentSoft`, `border`, `divider`, `danger`, `success`, `focusRing`), `scoreColors` per score appearance, a rem type scale (nothing below 13 px, buttons in sentence case), 8 px spacing, radii 8 / 12 / 16, `minTarget` 44 and the focus ring width. The light accent is `#5b4fa8` (between Nocturne accent 600 and 700) for 6.7:1 on white.
  - `index.ts`: `createAppTheme(scheme)`; 44 px minimum on `Button`, `IconButton`, `ToggleButton`; a 44 px slider thumb hit area; a 3 px focus-visible ring; underlined links; control borders in `border`; no dark-mode paper overlay. Not used by the app until 2.2.
  - Tests: `tokens.test.ts` checks every text role on every ground at 4.5:1, borders, focus ring and accent at 3:1, `onAccent` on `accent`, `text` on `accentSoft`, and score ink on page (checked to fail when a role is set too dim); `theme.test.ts` checks the theme reads the tokens.
- [x] 2.2 `ThemeProvider` + `CssBaseline enableColorScheme` in `main.tsx` following `prefers-color-scheme`; delete `src/index.css` rules and `App/App.css`; JSON views take the scheme's style; verify `npm test` and a dark-mode screenshot
  - `src/theme/AppThemeProvider.tsx` wraps the app in `main.tsx`: the theme for `useSystemColorScheme()` (`useMediaQuery("(prefers-color-scheme: dark)", { noSsr: true })`, also for the score's "Match theme" later) and `CssBaseline enableColorScheme`. `index.css` and `App/App.css` are deleted; the card is centred with `marginInline: auto` until the shell in 3.2. The Events and Debug Info JSON views use `darkStyles` or `defaultStyles` by scheme.
  - Tests: `AppThemeProvider.test.tsx` (dark from the first render, light, follows a change, body background and `color-scheme`). Checked: `npm test` (38 files, 214 tests), the Chromium fast lane (63 passed) and dark-mode screenshots at 390 × 844 and 1440 × 900.
  - Side effect: with the starter CSS gone, the page is no longer laid out wider than the phone, so the voice menu fits and F.1's `chromium-phone-portrait` scenario passes; its `test.fail` mark and the e2e README entry are removed.
  - Not covered here: the download chips still use MUI's default `secondary` colour (purple in light, pink in dark), which has no token; task 2.4 removes colour literals and should give them a token role.
- [x] 2.3 `index.html`: `viewport-fit=cover`, `theme-color` metas per scheme, app icon in `public/`, title fallback; html/body background; verify with a WebKit/Chromium safe-area emulation scenario (`layout-safe-areas.spec.ts`)
  - `index.html`: `viewport-fit=cover`, `color-scheme: light dark`, `theme-color` per scheme (the `surface` token, for the browser bars), an inline `html` background from the `bg` tokens (no flash before the JavaScript loads, none on overscroll), and the app icon (`public/icon.svg`, `public/apple-touch-icon.png` 180 px; the Vite logo is gone). `vite.config.ts` sets a default `VITE_APP_TITLE` for modes without one, so the title is never the raw placeholder.
  - Because the page now reaches under the notch, the theme pads `body` with the safe-area insets and the two sticky bars in `App` are offset by the top inset (both move to the shell in 3.2).
  - Tests: `src/theme/indexHtml.test.ts` keeps the colours in `index.html` equal to the tokens. `e2e/layout-safe-areas.spec.ts`: the page frame (html and body background, theme colour, title) in both schemes on every project; and, on Chromium phones with emulated iPhone 15 insets (DevTools `Emulation.setSafeAreaInsetsOverride`; WebKit cannot emulate them), no control starts under the notch or side insets, ends under the home indicator, or sits pinned under either after scrolling. It failed on the sticky score header before the offset, and fails without the side padding.
- [x] 2.4 Lint rule against color literals in `sx` outside `src/theme/`; fix the existing ones (e.g. `PartDownloads` hover hack); verify `npm run lint`
  - `.eslintrc.cjs`: `no-restricted-syntax` in `src/` (outside `src/theme/`, tests and test helpers) refuses hex, `rgb()`/`rgba()`, `hsl()`/`hsla()` string and template literals and MUI default palette paths (`grey.*`, `common.*`); checked to fire on each form.
  - Fixed: the download chips' `"&:hover": { color: "grey.50" }` hack (it only undid the starter CSS's `a:hover` colour, gone since 2.2) and their untokenised `secondary` colour: "Download JSON" is now an outlined `primary` chip. Added the `accentHover` token (MUI `primary.dark`, the hover fill of contained buttons and chips): MUI's derived dark accent left dark-mode text at about 4.2:1; the token test now checks `onAccent` on it too.

## 3. Shell and layouts

- [x] 3.1 `useLayout()` with the two media queries; unit test of the size → layout table including 820 × 1180 and 667 × 375
  - `src/layout/useLayout.ts`: `useLayout()` from `LANDSCAPE_QUERY` (checked first) and `DESKTOP_QUERY` with `noSsr`, and `layoutForSize()`, the same rules as a pure function. `useLayout.test.ts` checks a 12-row size table (phones both ways, iPhone SE landscape 667 × 375, iPad Air 820 × 1180 → portrait and 1180 × 820 → desktop, desktop and the edges of each query) for both, and that rotation switches the layout.
- [x] 3.2 `AppShell` with grid areas, `100dvh`, safe-area padding, and the transport bar docked at the bottom (from `multitrack-web-audio-playback`); `App/index.tsx` reduced to state + composition; scenario `layout-no-horizontal-scroll.spec.ts` at 320 px to 1440 px with a 6-part score
  - `AppShell` (`src/components/AppShell/`): a grid `100vh` / `100dvh` tall with `header` (top bar), `main` (scrolls on its own) and the docked transport, which is left out until a score is loaded. The bars pad themselves out of the top, bottom and side safe areas and `main` out of the side ones, replacing the body padding from 2.3; the page itself no longer scrolls. In phone portrait the part list scrolls in `main` rather than the page (Decision 3's fixed-height grid); the bars stay put the same way in every layout.
  - `useSinger()` (`App/useSinger.ts`) holds the app's state, generation and status; `App/index.tsx` only arranges it. A first `TopBar` holds the title ("Singer" in phone portrait), the status area and Upload; 3.3 adds the Score toggle and the About move. The score accordion stays in the content until 4.2.
  - `e2e/layout-no-horizontal-scroll.spec.ts`: with the new six-part fixture (`e2e/fixtures/six-parts.musicxml`) and About and the phoneme table open, sweeps 320–820 px (portrait), 568–932 px (landscape) and 900–1440 px (desktop); checks the page's and `main`'s scroll width and lists any element past the right edge. It failed at 320 px on the phoneme table (F.2), now sized from the type scale with tight cells; About is full width (was 80%).
  - The transport's empty status line no longer leaves a blank row (visually hidden while empty, still a live region).
  - Page object: `controlsInEdges({pinnedOnly})` counts controls outside every scrolling region as pinned; `scrollToEnd()` scrolls `main` too. `transport-keyboard.spec.ts` tabs up to 300 times: the transport now follows the part list in focus order, as on screen (F.4).
  - `AppShell.test.tsx`: landmarks, focus order of the docked transport, no transport row without a score.
- [x] 3.3 `TopBar` per layout (title, Score toggle, Upload) and move About / license per Decision 2; component tests for each layout
  - `TopBar`: title ("Singer" in phone portrait, "MusicXML Singer" elsewhere), status, a "Score" toggle (`aria-pressed`, once a score is loaded), Upload and, on desktop only, a "More" menu with About. Phone portrait uses icon-only Score and Upload ("Upload MusicXML") once a score is loaded; the bar is 56 / 48 / 64 px per layout and the title truncates first, so it fits at 320 px.
  - About and the licences stay below the parts on phones and move into an "About Oddvoices" dialog (with Close) on desktop.
  - The score is shown by default on desktop and on request on phones; until 4.2 it is a 300 px "Score" section above the parts (the "View MusicXML" accordion is gone).
  - `UploadButton` is now a real button that opens a hidden file input (before: a `<label>` with `tabIndex=-1`, so keyboard focus landed on an invisible input with no ring); `label`, `compact` and `variant` props.
  - Plain links (About, licences) take the accent colour; they were the browser's default blue, which fails contrast on the dark page.
  - Tests: `TopBar.test.tsx` (11: per layout title, status, Score and Upload names, icon-only in portrait, Score toggle state, More → About on desktop only), `UploadButton.test.tsx` (button opens the chooser; text and icon-only names), theme link colour. Page object: `openScore()` uses the Score toggle, new `openAbout()`; `open()` waits up to 20 s for the app to load (a cold dev server took over 5 s twice in phone portrait).
- [x] 3.4 Rotation keeps state: scenario `layout-rotate-keeps-state.spec.ts` (playing + lyrics draft survive portrait ↔ landscape)
  - `e2e/layout-rotate-keeps-state.spec.ts` (phone-portrait projects, Chromium and WebKit): with an unsaved Alto lyrics draft open and playback running, turns 390 × 844 → 844 × 390 → 390 × 844 and checks after each turn that the layout switched (`data-layout`), the position moved on, playback is still running, no part was started again (engine's part starts), and the draft is still in the editor; after the round trip the part list is back where it was scrolled to (within 5 px). It passes without code changes: `useLayout()` only rearranges, and the shell keeps one tree, so nothing remounts.
- [ ] 3.5 Phone landscape: part list scroll region and the ≥ 270 px content height; scenario at 844 × 390 and 667 × 375

## 4. Score viewer

- [x] 4.1 Rewrite `OpenSheetMusicDisplay` as a memoized function component with `ResizeObserver` (width-only, debounced) and load-on-file-change; component test with a mocked OSMD that counts `render()` calls (no render on unrelated prop changes)
  - Before: a class component whose `componentDidUpdate` loaded and rendered the file again on every update of `App`, with OSMD's own window-resize handling on.
  - Now: a memoized function component; OSMD is created once per container (`autoResize: false`, SVG backend), `load()` + `render()` run only when `file` changes (a load that finishes after the file changed is ignored), and a `ResizeObserver` lays the score out again only when the container's width changes, 150 ms after it settles. A load error shows "This score can't be displayed." (`role="alert"`) instead of an unhandled rejection. Checked in the browser: the score re-flows to 700 px after a resize, no console errors.
  - Tests (`OpenSheetMusicDisplay.test.tsx`, mocked OSMD counting `load()` and `render()`): one load and one render; none on five parent re-renders; one more of each for a new file with the same OSMD; one render per settled width change and none for a height-only change; none before the score has loaded; stale loads ignored; the error message; `clear()` on unmount.
- [ ] 4.2 Score placement per layout (portrait full-screen dialog, landscape side pane with expand, desktop main column) ; scenarios for each layout including "Playback does not re-render the score"

- [x] 4.3 Score dark mode: resolve `match | light | dark` with the stored choice (`scoreAppearance`), map to `scorePage`/`scoreInk` tokens, apply through OSMD colour options (check whether the installed OSMD supports `darkMode`) and re-render without reloading or losing scroll; unit tests for resolution and persistence, component test that changing appearance calls `render()` but not `load()`; scenario `score-dark-mode.spec.ts` renders every fixture in dark mode and fails on any SVG `fill`/`stroke` below 4.5:1 against the page
  - Changed approach, recorded in `design.md` Decision 6: OSMD 1.8.6 applies notehead colours only at load, so instead of its colour options + `render()`, the viewer's surface maps OSMD's literal `#000000` fills and strokes (and the SVG's default fill) to the ink token. Switching is a style change: no load, no render, scroll kept. Light page ink is pure black (spec: "black notation on a white page").
  - Code: `src/theme/scoreAppearance.ts` (`match | light | dark`, `resolveScoreAppearance`, `localStorage` `scoreAppearance` read and write that survive blocked storage), `useScoreAppearance()` (follows the system while "match"), `scoreSurfaceSx()`; the viewer takes a resolved `appearance` prop; `App` passes the resolved choice (default "match") until the control in 4.4.
  - Tests: `scoreAppearance.test.ts` (resolution table, storage, invalid value, blocked storage, hook follows the system and remembers a choice); viewer component tests (appearance change restyles without `load()` or `render()`, black mapped to ink, other colours untouched). `e2e/score-dark-mode.spec.ts`: all 17 fixture scores in dark mode with no painted colour below 4.5:1 against the page (checked to fail without the stroke mapping), black on white in light mode, and a scheme change while the score is open restyling the same SVG.
- [ ] 4.4 "Score appearance" control (Match theme, Light page, Dark page) in the score pane header and the portrait score dialog; component test for names and selection; scenarios for the spec's "Light page in a dark app", "Choice remembered" and "Scheme changes while the score is open"

## 5. Status and empty state

- [x] 5.1 `StatusArea` (`role="status"`, errors `role="alert"` with Retry for voice load); component tests for each message in the spec
  - `src/components/StatusArea/` (`appStatus` derives the message; 14 component tests cover each spec message and the Retry action). It sits under the score toggle until task 3.2 moves it into the top bar; the score toggle now only reads "View MusicXML" / "Upload a MusicXML file to view it here.".
  - Retry calls `retryFailedVoices()` (clears the failed voices' errors, reloads the default voice if it failed) and asks again for every part; parts whose input is unchanged are skipped, so only failed parts are re-requested.
  - The full-lane scenario "a voice that fails to load is reported…" now also checks the status error and its Retry.
  - The transport still says "Audio is being generated…": `multitrack-web-audio-playback`'s "Nothing ready yet" scenario requires it, so it stays (F.3).
- [ ] 5.2 `EmptyState` with primary upload, explanation, "Try a sample" (sample copied to `public/samples/`), and desktop drag-and-drop; component test for drop handling and scenario `empty-state.spec.ts`

## 6. Integration checks

- [ ] 6.0 Update the e2e page object for the new shell (top bar Upload, Score toggle, status area); verify every fast- and full-lane pipeline scenario still passes unchanged otherwise
- [ ] 6.1 Axe scans (both schemes) on empty, generating, ready, playing and score-open states at the three viewports; verify no violations
- [ ] 6.2 Emulated `iPhone 15`, `iPhone SE`, `Pixel 7` in both orientations: screenshots attached to the checkpoint; reduced-motion and 200% zoom scenario
- [ ] 6.3 Update `musicxml-singer-with-oddvoices/README.md` (layouts and theme tokens) and `CLAUDE.md` design rules; verify links resolve

## 7. Manual device checks

- [ ] 7.1 iPhone (Safari and Home Screen) and Android: both orientations, notch/safe areas, rotation while playing, on-screen keyboard while editing lyrics, dark and light, the dark score in a dim room and in sunlight, largest text size

## Follow-ups

<!-- Park unrelated findings here (one line each: what, where seen, repro). -->

- [x] F.1 At 390 px wide the part's voice select is half off-screen (x 340–404) and the download-chip row's grid covers it, so it cannot be tapped. Seen in e2e-browser-tests task 1.3; repro: `e2e/page-object.spec.ts` "page object changes a part's voice" on `chromium-phone-portrait`, which is marked `test.fail` until this is fixed (remove the mark when it passes). Expected to be fixed by tasks 3.2 / 3.5 here and by the part card in `accessible-part-mixer-controls`.
  - Since `multitrack-web-audio-playback` 4.4 removed the per-part `<audio>` players, the select opens at 390 px, but in the fast lane the menu option "quake" (low in the list) is still covered by the menu backdrop; the full lane's "cicada" is reachable, so the two `edits-regenerate.spec.ts` marks were removed there.
  - First CI run with WebKit (PR 12): WebKit's emulated tap at 390 px does reach the select, so only `chromium-phone-portrait` is marked `test.fail`; check the layout on a real iPhone too.
  - Fixed by task 2.2: deleting `index.css` (its `body { display: flex; place-items: center }` sized the page to its content) brings the page back to the phone's width, and the scenario passes on `chromium-phone-portrait`; mark removed. The real-iPhone check stays in 7.1.

## Workflow follow-up

- Archive with `openspec archive responsive-layout-and-design-tokens` after review.
- [x] F.2 At 390 px wide the page is wider than the screen, so text that should wrap is cut off at the right edge: the upload error alert (`App`, e2e-browser-tests F.9) and the part's "no lyrics" note (`Part`, F.5) both lose their ends, and the transport row's time field runs off-screen. Seen in e2e-browser-tests F.9 (screenshot of `invalid-upload` at `chromium-phone-portrait`). Check with a no-horizontal-overflow assertion at 390 × 844 once the layout is reworked.
  - After task 2.2 the page is laid out 465 px wide at 390 px (was 559): the rest comes from the About section's phoneme table (`PhonemeGuide`), which has no horizontal scroll wrapper. Task 3.2's `layout-no-horizontal-scroll.spec.ts` covers it.
  - Fixed in task 3.2: the phoneme table fits at 320 px and the scenario checks every width from 320 to 1440 px.
- [ ] F.3 Generation progress is shown twice: the status area ("Generating audio · N of M parts ready") and the transport's "Audio is being generated…" (kept because `multitrack-web-audio-playback`'s spec "Nothing ready yet" requires it). Once that change is archived, consider a delta that lets the transport defer to the status area. Also: an app load failure (`useOddVoicesApp` init) only logs to the console, so the status stays "Loading the singer…" forever; it should become a status error.
- [ ] F.4 Keyboard users reach the docked transport only after every part's controls (focus order follows the screen; with six parts that is over 60 Tabs). Space plays and pauses from anywhere, but consider a "Skip to playback" link at the start of the page, or a landmark (`region` "Playback") that screen readers can jump to. Seen in task 3.2 (`transport-keyboard.spec.ts`).
