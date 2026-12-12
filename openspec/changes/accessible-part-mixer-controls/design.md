# Design: Accessible part cards and mixer controls

## Context

See proposal.md (Why). `Part/index.tsx` composes `PartAudio` (replaced by `PartCurrentLyric` plus a minimal Mute/Solo pair in `multitrack-web-audio-playback`), `PartDownloads` (two `Chip` links with object URLs), `VoiceSelect` (unlabeled MUI `Select`), `PartLyrics` (inline edit with four contained buttons) and two JSON accordions with `CopyIconButton` inside `AccordionSummary`. `useGenerateAudio` logs synthesis failures and does not expose them per part. Tokens, the shell and the e2e harness come from the two earlier changes.

## Goals / Non-Goals

**Goals:**

- One part card component used for every state and every layout.
- A mixer row that is the visual and tab-order priority in each card.
- An app-wide accessibility baseline enforced by tests in CI.

**Non-Goals:**

- Engine changes beyond exposing per-part failure state.
- Reordering parts, renaming parts, colour-coding parts by voice type.

## Decisions

### 1. Card anatomy and order

`PartCard` = header (`h2` part name; secondary line from `splitParams`; status chip when not ready) → `PartMixer` → `PartCurrentLyric` → footer (`VoiceSelect`, `PartMenu` button). Tab order follows visual order: Mute, Solo, volume, Voice, More actions. The header is not interactive. On desktop the card is a compact row-like card in the mixer column; on phones it is full width.

Approved with the mockup (task 1.1, "Build it as shown"; the "Part card" board in `responsive-layout-and-design-tokens/mockups/layouts.html`):

- Header: the part name as the `h2`; a split part's voice and chord level as secondary text ("Voice 2 · chord 1 of 2"); a status chip on the right, "Generating…", "Regenerating…", "Failed", or for a ready part "Muted", "Solo" or "Silenced by solo" (muted first: a muted part is silent even when soloed). No "Part N" label.
- The card is a region named by the part's full label ("Soprano, voice 2, chord 1 of 2"), since split parts share a heading; controls name their target with the same label.
- Phone portrait: Mute and Solo with text, then Voice and More at the end of the row; the volume slider on its own row; then the current lyric. Phone landscape and the 400 px desktop column: one row of icon-only Mute and Solo, the slider, Voice and More, then the current lyric. The current-lyric line keeps its height while stopped.
- Generating: "Generating audio…" in place of the lyric, controls unavailable. Failed: the error and a Retry in place of the lyric.
- Menu order: Edit lyrics | Download audio (.wav), Download JSON, Copy lyrics | Show conversion details (dividers between the groups); downloads and copy are unavailable until the part is ready.

- *Alternative: keep accordions for Lyrics / Events / Debug.* Lost: accordions with buttons in their summaries produce the nesting bug, and three disclosures per part on an 8-part score is a long, uniform list (Miller, jobs filter).

### 2. Mixer controls

`PartMixer` uses `IconButton`s with `aria-pressed`, accessible names "Mute <part>" / "Solo <part>", icons `VolumeUp`/`VolumeOff` and `Headphones` (outlined vs filled per `music-ui-iconography`), and a short visible text state on wide layouts ("Muted", "Solo"); the volume `Slider` is named "<part> volume" with `aria-valuetext` "70%". Phone portrait puts the slider on its own row; landscape and desktop keep one row. Mix state lives in the playback provider (source of truth for the engine), keyed by part index and reset on a new upload.

### 3. Overflow menu and dialogs

`PartMenu` is an MUI `Menu` from a `MoreVert` `IconButton` named "More actions for <part>". Downloads are `MenuItem component="a"` with `download` and the existing file-name logic (moved to a pure `partFileName()` with unit tests). "Copy lyrics" uses the existing clipboard hook and confirms with a snackbar announced via `role="status"`. `LyricsDialog` and `ConversionDetailsDialog` are MUI `Dialog`s (`fullScreen` below the portrait breakpoint) that rely on MUI's focus trap and restore focus to the menu button. The lyrics dialog's actions bar is sticky and the field uses `scroll-margin` so the caret stays above the keyboard (`useKeepCaretInView` scrolls the dialog when the window or the visual viewport shrinks; `interactive-widget=resizes-content` was tried in the viewport meta and dropped because WebKit logs an error for it).

### 4. Failure state per part

`useGenerateAudio` records `failed[i]` with the error message when a request fails and is still the latest, clears it on a new request, and exposes `retryPart(i)` (re-sends the latest input). This is the only change to generation logic.

### 5. Accessibility baseline

- `UploadButton`: remove `tabIndex={-1}`; the visually hidden input stays focusable via the label's `htmlFor` pattern, or the button triggers `input.click()`; verified by keyboard test.
- `CopyIconButton` only appears in dialogs and menus, never inside another control.
- Heading levels: `TopBar` title `h1`; part names and About / Phoneme guide / License `h2`.
- `SkipLink` as the first focusable element.
- `@axe-core/playwright` scan helper in `e2e/helpers/axe.ts` used by every state scenario; a target-size helper measures every visible control's bounding box.
- ESLint `jsx-a11y` plugin (recommended rules) added to the lint config.

## Risks / Trade-offs

- [Moving Events/Debug into a dialog hides them from arrangers who used them] → one tap from the menu; label states its purpose ("conversion details").
- [Icon-only mixer toggles are ambiguous on phones] → text state on wide layouts, accessible names everywhere, and a one-time legend ("M = mute, S = solo") is not needed because icons follow common mixer semantics; revisit after the manual check.
- [`jsx-a11y` surfaces many existing warnings] → fix in the same slice as the component they belong to; lint stays at `--max-warnings 0`.

## Migration Plan

One deploy; revert to roll back. No stored data.
