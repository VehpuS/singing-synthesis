# Proposal: Accessible part cards and mixer controls

## Why

Each part is where a singer spends their time: find their part, hear it louder or alone, fix a lyric, download it. Today a part is a loose row of a heading, a native player, two coloured download chips, an unlabeled voice `Select`, and three accordions (Lyrics, Events, Debug Info). A pass with `design-audit`, `ui-consistency`, `music-ui-iconography`, `laws-of-ux` and `modern-web-guidance` (accessibility guides) finds:

- **Keyboard users cannot upload.** `UploadButton` renders the label with `tabIndex={-1}`, so the only way to start is unreachable by Tab.
- **Unlabeled and mislabeled controls.** The voice `Select` and the lyrics textarea have no label; the copy buttons are icon-only `button`s nested inside accordion summary `button`s (invalid nesting, double activation); part names use `h6` with no `h1`–`h5` above them.
- **Debug surfaces compete with the task.** "Events" and "Debug Info" JSON accordions sit at the same level as Lyrics on every part (Hick's law, kill questions in the jobs filter): useful to arrangers reporting conversion bugs, noise to singers.
- **Inconsistent action styling.** Downloads are filled `Chip`s with a hover colour hack; lyrics actions are four `contained` buttons of equal weight (Save, Cancel, Reset, Restore), so there is no primary action.
- **No mixer.** `multitrack-web-audio-playback` adds engine volume/mute/solo and a minimal toggle pair; singers need a clear, touch-sized mixer row per part (the core rehearsal task) that works the same on phones and desktop.
- **Lyrics editing is cramped on phones**: an inline `TextareaAutosize` with buttons above it, hidden by the on-screen keyboard.

## What Changes

- A part card with one anatomy in every state (generating, ready, failed): heading (part name, voice/chord detail as secondary text), the mixer row (Mute, Solo, volume slider), the current lyric, and an overflow menu.
- The mixer row: Mute and Solo toggles with `aria-pressed` and the part name in their accessible names, and a volume slider named "<part> volume", all at least 44 × 44 px; on phone portrait the volume slider sits on its own line below the toggles. Solo-in-place states are visible without colour alone (icon fill + text).
- Voice choice moves into the card as a labeled select ("Voice"), with a loading indicator while that part regenerates.
- The overflow menu ("More actions for <part>") holds Edit lyrics, Download audio (.wav), Download JSON, Copy lyrics, and "Show conversion details" (the Events and Debug JSON, opened in a dialog, with Copy). Order follows `ui-consistency`: edit, downloads, copy, details.
- Lyrics editing in a dialog (full-screen on phones) with a labeled text field, one primary Save, a secondary Cancel, and "Restore generated lyrics" as a tertiary action with confirmation; the dialog stays above the on-screen keyboard.
- An accessibility baseline for the whole app: reachable upload, valid button nesting, a heading outline (`h1` app title, `h2` per part), visible focus, skip link to the parts, failed-part errors with Retry, and zero axe violations in the browser suite.

Out of scope: engine behavior (gain curves, solo semantics are in `multitrack-playback`), the shell layout and tokens (`responsive-layout-and-design-tokens`), new synthesis features (per-part tempo, phoneme editing), saving mixes between visits.

## Capabilities

### New Capabilities

- `part-cards`: what a part shows and lets the user do, in every generation state: heading, mixer controls, voice, current lyric, lyrics editing, downloads and conversion details.
- `ui-accessibility`: app-wide accessibility rules that every surface must meet (keyboard reachability, names, headings, focus, targets, announcements, automated checks).

### Modified Capabilities

None. The minimal Mute/Solo pair from `multitrack-web-audio-playback` was a UI stop-gap described in its design, not a spec requirement.

## Impact

- Code: `src/components/Part/` restructured (`PartCard`, `PartMixer`, `PartMenu`, `LyricsDialog`, `ConversionDetailsDialog`, `VoiceSelect` labeled); `UploadButton` fixed; `CopyIconButton` moved out of accordion summaries; `AboutSection` / `PhonemeGuide` heading levels.
- Tests: component tests per new component (names, `aria-pressed`, menu order, dialog focus), Playwright scenarios per layout, axe scans.
- Depends on `e2e-browser-tests` (suite, axe), `multitrack-web-audio-playback` (engine mix API) and `responsive-layout-and-design-tokens` (tokens, shell); implement after both, or after the engine with the old shell if the layout work is delayed.
