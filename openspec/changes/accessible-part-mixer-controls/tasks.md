# Tasks

All commands run in `musicxml-singer-with-oddvoices`. Follow `openspec/changes/CLAUDE.md`: one subtask per slice, then checkpoint. Use `ui-consistency`, `music-ui-iconography`, `laws-of-ux` and `modern-web-guidance` (accessibility, dialog, menu guides) for each UI slice.

## 1. Approval

- [x] 1.1 Add the part card to `responsive-layout-and-design-tokens/mockups/layouts.html` (ready, generating, failed, soloed states; phone portrait and desktop); get the user's approval of the anatomy and menu order and record changes in `design.md`
  - Built (awaiting approval): a "Part card" board under the frames in `responsive-layout-and-design-tokens/mockups/layouts.html`, also published as a private page for review. It shows the card ready, playing, soloed, silenced by another part's solo, muted, split and regenerating, generating, failed, and with "More actions" open, at the phone portrait width and in the 400 px desktop column, plus all four SATB cards in the 764 px desktop column.
  - Proposed beyond `design.md`: in the 400 px desktop column (and phone landscape) Mute and Solo are icon-only, so the volume slider has room; on phones they keep the text "Mute" / "Solo". In every layout the state is also written in the card's status ("Muted", "Solo", "Silenced by solo"). The visible text never changes with the state, so the visible label stays part of the accessible name (WCAG 2.5.3).
  - Approved as shown (2026-12-12), including icon-only Mute and Solo in the desktop column and phone landscape, and the menu order; recorded in `design.md` Decision 1.

## 2. Accessibility foundations

- [x] 2.1 Add `eslint-plugin-jsx-a11y` (recommended) and the `e2e/helpers/axe.ts` and target-size helpers (Playwright and axe come from `e2e-browser-tests`); verify `npm run lint` and a helper self-test scenario pass
  - `plugin:jsx-a11y/recommended` is on. Today's code passes it unchanged, since MUI renders the native elements. A throwaway `<img>` without `alt` confirmed the rule runs.
  - `e2e/helpers/axe.ts` (`axeViolations`) replaces the scan in `a11y-axe.spec.ts`. `e2e/helpers/targets.ts` (`targetProblems`) finds controls under 44 × 44 px and overlapping controls.
  - `e2e/a11y-helpers.spec.ts` self-tests both on fixed pages. Each check fails on its bad page and passes on the clean one.
- [x] 2.2 Make upload keyboard-reachable (remove `tabIndex={-1}`); component test that Tab reaches it and Enter opens the chooser (input `click` spy); scenario `upload-keyboard.spec.ts`
  - Already a real button: `responsive-layout-and-design-tokens` 3.3 rewrote `UploadButton` (no `tabIndex={-1}`; it calls the hidden input's `click()`). This slice adds the tests.
  - `UploadButton.test.tsx`: Tab reaches the button (text and icon-only forms), Enter and Space each open the chooser, and the hidden input is never a Tab stop.
  - `e2e/upload-keyboard.spec.ts` runs on a fresh page in every project: Tab until an upload control has focus, Enter opens the file chooser, and the chosen score loads. The scenario must listen for the chooser before the first key press: a listener added just before Enter misses it at random (Playwright switches on interception asynchronously).
- [x] 2.3 Heading outline and `SkipLink`; component test of heading levels; scenario for "Skip to parts"
  - Headings: the top bar's `h1`; each part's name `h2`; "About Oddvoices" and "Copyrights" `h2`, "Phonetic entry" `h3`; the score pane's "Score" `h2` (already). MUI renders `subtitle1` / `subtitle2` as `<h6>`, which put "Part 1", "Lyrics", "Events", "Debug Info", "Generating audio output..." and "Phoneme Guide" in the outline as level-6 headings; the theme now maps both subtitles to `p` and those labels say `component="p"`. The phone About accordion's heading now wraps its button: a heading inside a button is not listed as a heading.
  - Each part is a `section` (id `part-<index>`, `aria-labelledby` its heading, `tabIndex={-1}` with a focus ring), so F.1 is done too: the page object finds a part with `getByRole("region", { name })`, not an XPath.
  - `SkipLinks` (`src/components/SkipLinks/`), first in the header once there are parts: "Skip to parts" (the first part; left out while the score covers the parts) and "Skip to playback" (the first enabled transport control), hidden until focused, then shown top-left at 44 px. They move focus with script rather than following a fragment, which Safari does not move focus for. "Skip to playback" covers responsive F.4.
  - Tests: `SkipLinks.test.tsx` (first Tab stop, focus moves, the next Tab continues from the target, a missing target leaves focus); `Part.test.tsx` (region named by the part, one `h2`, not a Tab stop); `AboutSection.test.tsx` (heading levels); `theme.test.ts` (subtitles are paragraphs). `e2e/headings-skip-links.spec.ts` in every project: the outline (one `h1`, then the four parts at level 2, no skipped level), the first Tab shows "Skip to parts" at 44 px and Enter focuses Soprano, and "Skip to playback" lands in the transport.
  - `layout-zoom-200.spec.ts` now passes over visually hidden elements (1 px, clipped), as it did zero-size ones: it reported the unfocused skip links as covered and cut off.

## 3. Part card

- [x] 3.1 `partFileName()` pure helper with unit tests (spec's download-name scenario), used by downloads
  - `src/components/Part/partFileName.ts`: the name rules `PartDownloads` built inline (part, `_(voice_N)` when split into voices, `_chord-level_N-M` when it has chords). New: characters no file system accepts (`/ \ : * ? " < > |`) become `-`, and a part with no name is called "Part N". `partFileName.test.ts` covers the spec's `Soprano_(voice_2)_chord-level_1-2.wav` and each case; the full lane's `downloads.spec.ts` still checks the names of real downloads.
- [x] 3.2 Per-part failure state and `retryPart(i)` in `useGenerateAudio`; hook tests for fail → retry → success and for a superseded failure being ignored
  - The per-part failure (`partErrors`, kept audio, superseded failures dropped) came with `multitrack-web-audio-playback`. New here: `retryPart(i)` re-sends the request that failed (a no-op unless the part's latest request failed), and a new request clears the part's error as it starts, so the part shows it is generating rather than the old error (design: "clears it on a new request"). A request that is skipped as a duplicate leaves the error. `useSinger` passes `retryPart` on for the part card (3.3).
  - `useGenerateAudio.test.tsx`: fail → Retry (same input re-sent, error gone while it runs) → audio; nothing left to retry afterwards; a failure superseded by a newer request shows no error and leaves nothing to retry; the error clears when something new is asked for.
- [x] 3.3 `PartCard` header and states (generating, ready, failed with Retry); component tests per state
  - The part (`Part/index.tsx`) is now a card: a `section` region named by the part's full label (`partLabels()`: heading "Soprano", secondary "Voice 2 · chord 1 of 2", label "Soprano, voice 2, chord 1 of 2"), with `PartHeader` (the `h2`, the secondary text, a status chip from `partStatus()`). The "Part N" label is gone.
  - States: generating ("Generating…" chip, "Generating audio…" line, no controls); failed (a "Failed" chip with no audio; the error with "Retry <part>", which calls `retryPart`); regenerating ("Regenerating…" chip, controls kept); ready (no chip at the defaults, or "Muted" / "Solo" / "Silenced by solo" from the playback mix through `usePartMix`, which also works outside a provider). The current lyric moved out of `PartPlayback` into its own line, which keeps its height while stopped.
  - The old controls (Mute / Solo pair, download chips, voice select, lyrics and JSON accordions) stay below the header until 3.4–4.5 replace them.
  - Tests: `partLabels.test.ts`, `partStatus.test.ts`, and per state in `Part.test.tsx` (generating, failed with Retry, ready with each mix status, regenerating, split heading). The page object's `partNames()` reads the regions' names, so scenarios name split parts "Piano, chord 1 of 3" and "Women, voice 1".
- [x] 3.4 `PartMixer` (Mute, Solo, volume; names, `aria-pressed`, `aria-valuetext`, "Silenced by solo") wired to the playback provider, replacing the stop-gap pair; component tests and scenario `part-mixer.spec.ts` (effective gains via diagnostics, targets ≥ 44 px, phone portrait slider row)
  - `PartMixer.tsx`: `PartToggles` (MUI `ToggleButton`s, so `aria-pressed`; named "Mute <part>" / "Solo <part>"; `VolumeUp`/`VolumeOff` and outlined/filled `Headphones` icons; "Mute" / "Solo" text in phone portrait, icon-only in landscape and the desktop column) and `PartVolume` (a 0–100 % `Slider` in 5 % steps, named "<part> volume", value text "70%", the percentage shown beside it; a 44 px tall hit area). Both read the mix with `usePartMix` and write it to the engine, and are present but unavailable until the part has audio (spec: Generating part). They replace the stop-gap `PartPlayback` pair (deleted; the current lyric moved to `PartCurrentLyric.tsx`).
  - Rows per the approved mockup: phone portrait has Mute, Solo, then the voice select at the end of the row and the slider on its own row; landscape and desktop have one row. The voice select moved into the row (3.5 restyles it); the download chips stay below until 4.1.
  - Tests: `PartMixer.test.tsx` (names, `aria-pressed`, effective gains, icons per state, compact names, volume value text and gain, disabled); `Part.test.tsx` (the mixer is disabled while generating). `e2e/part-mixer.spec.ts` in every project: solo, mute and volume change the effective gains, the other cards say "Silenced by solo" and stay operable, each card's mixer controls are ≥ 44 px with no overlap (`targetProblems`), and the slider has its own row in phone portrait. Page object: `mixToggle()`, `volumeSlider()`, `setVolume()`, `partStatus()`; Mute and Solo are found by their full names.
  - `e2e/helpers/targets.ts` now measures a slider by its root (it measured MUI's hidden range input, which is sized to the 20 px thumb); a self-test case in `a11y-helpers.spec.ts` covers it.
- [x] 3.5 Labeled `VoiceSelect` with regenerating indicator; component test for the "Change voice" scenario
  - `VoiceSelect` shows its visible label "Voice" above the voice, inside the control (approved mockup; no floating label adding height), keeps the name "Voice for <part>", is a 44 px target (the combobox itself, not only its outline), and is unavailable while the part's first audio is generating. The regenerating indicator is the card's "Regenerating…" chip from 3.3.
  - Tests: `VoiceSelect.test.tsx` (visible label with the voice, choosing a voice updates only that part, disabled); `Part.test.tsx` "change voice" (chip "Regenerating…", the control reads "quake"). The page object's `voice()` reads the value under the label. `part-mixer.spec.ts`'s target check covers the select (it caught the 40 px combobox inside a 44 px outline).

## 4. Menu and dialogs

- [x] 4.1 `PartMenu` with the five items in order and readiness rules; component test for order and disabled states
- [x] 4.2 `LyricsDialog` (labeled field, Save primary/disabled until changed, Cancel, Restore with confirm, full-screen on phones, focus return); component tests; scenario `lyrics-dialog-keyboard.spec.ts` with a simulated on-screen keyboard (reduced visual viewport)
- [x] 4.3 `ConversionDetailsDialog` with Events and Debug JSON and a Copy per section (snackbar announced); remove the old accordions and `CopyIconButton` from summaries; component tests
- [x] 4.4 Update the e2e page object for the part card, menu and lyrics dialog (downloads become menu items); verify the full-lane download and edit scenarios pass with only locator changes
  - Done: the page object waits on `data-part-state`, downloads and lyrics go through the More menu and the lyrics dialog, and `layout-rotate-keeps-state` keeps an open lyrics draft across rotation. The full lane runs in CI on the PR; `Part.test` covers menu → Edit lyrics → Save → focus back on the menu button. `useKeepCaretInView` keeps the caret and Save in view when the on-screen keyboard shrinks the page. (The viewport meta key `interactive-widget=resizes-content` was tried and dropped: WebKit logs "Viewport argument key not recognized", which failed every WebKit scenario in CI.)
- [x] 4.5 Remove `PartLyrics`, `PartDownloads` chips and dead code; update `Part.test.tsx`; verify `npm test` and `npm run lint`
  - Removed `PartLyrics`, `PartDownloads`, `CopyIconButton` (no longer used: the dialogs have their own Copy buttons) and their tests; the e2e README's naming-gaps table is empty now.

## 5. Integration checks

- [x] 5.1 Axe scans with zero violations on every state in the `ui-accessibility` spec, both schemes, three viewports; wire them into the PR test workflow and verify the job fails on a deliberately unlabeled button (then remove it)
  - `a11y-axe.spec.ts` also scans the part menu, the lyrics dialog and the details dialog; the fast lane (`npm run e2e`) already runs it on every pull request. The details dialog showed react-json-view-lite 1.2's list markup as critical `aria-required-children`; 2.5 renders a tree, named after each section.
  - Canary: a throwaway branch (`claude/axe-canary-1797064282`) with one unlabeled button in each part card; the dispatched test workflow (run 48952725301) failed its fast-lane job with `button-name (critical)` in every Chromium a11y-axe run. Never merged; deleting the remote branch was refused from this session (HTTP 403), so it is left for Moshe to delete.
- [ ] 5.2 Screen reader pass: VoiceOver (iOS Safari) and NVDA or VoiceOver (desktop) through upload → play → solo own part → edit lyrics → download; record findings as follow-ups
- [x] 5.3 Update `musicxml-singer-with-oddvoices/README.md` ("How to use the App" with the mixer and menu) and verify it matches the UI
  - "How to use the App?" is now six steps (upload, wait or retry, play, mix, change voice, More actions); each control is named as the UI names it (checked against `App`, `TopBar`, `PartMixer`, `PartMenu` and `LyricsDialog`). "How playback works" mentions the volume slider.

## 6. Manual device checks

- [ ] 6.1 iPhone and Android, both orientations: mixer usability with a thumb, lyrics dialog with the keyboard open, downloads saving to Files / Downloads

## Follow-ups

<!-- Park unrelated findings here (one line each: what, where seen, repro). -->

- [x] F.1 Expose each part card as a region named by its part (for example a `section` with `aria-labelledby` on the part heading), so screen-reader users can jump between parts and the e2e page object can scope to a part by role instead of today's XPath workaround (`e2e/pages/app.ts` `part()`). Seen in e2e-browser-tests task 1.3.
  - Done in 2.3: each part is a `section` named by its heading, and the page object's `part()` uses the region.
- [x] F.2 `a11y-axe.spec.ts` (5.1) sometimes reported `color-contrast` in the part menu, lyrics dialog and details dialog states in light mode: axe ran while the menu or dialog was still fading in, so its text was partly transparent. Seen in the Chromium fast lane while fixing responsive F.3 and F.6 (failed in about half the light runs with `--repeat-each 2`).
  - Done: the scan first waits for running animations inside MUI modals (menus and dialogs) to end; 24 of 24 runs passed with `--repeat-each 4`.

- [x] F.3 In the narrowest desktop column (380 px, windows about 900 to 1270 px wide), More did not fit the one row and wrapped onto a line of its own under the slider, so only three parts fit beside the score. Seen on the live site at 900 and 1024 px (Dec 22).
  - Done: the one row no longer wraps. The slider takes what Mute, Solo, Voice and More leave, and its visible percentage shows only where the row has room (container queries on the card's mixer, from 340 px); elsewhere the slider shows it in a label while moved or focused, and the value text is unchanged. On a card under 296 px wide (for example a phone on its side with a wide notch inset) the slider moves to a row of its own instead. `e2e/part-mixer.spec.ts` checks More on the row in every non-portrait project and at 900, 1024 and 1280 px.

## Workflow follow-up

- Archive with `openspec archive accessible-part-mixer-controls` after review.
