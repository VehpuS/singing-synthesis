# Proposal: Responsive layout and design tokens

## Why

The app is a 800 px-wide card inside the leftovers of the Vite starter template, and it was never shaped for phones. A `design-audit` pass over the code (dimensions 2, 4, 12, 13, 14), checked against `laws-of-ux` and `apple-hig-ios`, finds:

- **Wasted width on phones.** `src/index.css` centers the body with `display: flex; place-items: center`, `App.css` gives `#root` `padding: 2rem` and `text-align: center`, and the `Paper` adds `paddingInline: 3` and `marginInline: 1`. On a 390 px phone the parts get roughly 260 px.
- **Landscape phones are unusable.** The sticky score accordion has a fixed 300 px body; on an 844 × 390 phone it plus the sticky toolbar (pinned at a magic `top: 50`) cover nearly the whole screen. Nothing tracks the dynamic viewport height or the notch's safe areas.
- **Desktop wastes the screen.** Everything is one 800 px column; the score and the parts cannot be seen side by side.
- **No theme.** The page follows the system color scheme (`color-scheme: light dark`, `#242424` background) but MUI uses its default light theme, so in dark mode a white card sits on a dark page; the JSON views are hard-coded dark. Colors, sizes and offsets are scattered `sx` literals. `index.html` has no `theme-color`, no `viewport-fit=cover`, and the Vite favicon.
- **The score viewer re-renders on every parent update** (`componentDidUpdate` reloads the file whenever any prop changes) and sizes itself only on window resize.
- **The primary action is not obvious** (Hick's and Jakob's laws): when empty, the page leads with a disabled accordion that says "Upload a MusicXML file to view it here", while the upload button sits in a separate bar below.

## What Changes

- Replace the starter CSS with a small token set (color, type scale, spacing, radius, elevation, target size) and an MUI theme built from it, with light and dark schemes that follow the system setting. The dark scheme is derived from choir-lms's Nocturne palette.
- A responsive app shell with three layouts chosen by size, not device:
  - **Phone portrait** (narrow): a compact top bar (title, status, Score, Upload), a full-width part list, and the transport bar docked at the bottom within thumb reach.
  - **Phone landscape** (short, height under 500 px): a single slim top bar, the transport bar in one 56 px row at the bottom, and the score opened beside the part list as a side pane instead of above it.
  - **Desktop / tablet** (wide, 900 px and up): the score in the main column and the parts as a mixer column beside it, with the transport bar docked at the bottom.
- The page fills the dynamic viewport (`100dvh`), respects safe-area insets on notched phones in both orientations, and never scrolls horizontally.
- An empty state that leads with one primary "Upload MusicXML" action (and drag-and-drop on desktop), with a one-line explanation and a sample score link.
- One status area for app/voice/synthesis progress and errors, announced to screen readers.
- A dark mode for the score itself: by default the score follows the app's scheme (light notation on a dark page in dark mode, easier on the eyes in a dim rehearsal room), with a "Score appearance" choice (Match theme, Light page, Dark page) remembered on the device.
- The score viewer renders only when the file, its container size or its appearance changes, fits its container width, and can be shown or hidden from the top bar in every layout.
- `index.html`: `viewport-fit=cover`, `theme-color` per scheme, an app icon and a title fallback.

Out of scope: a manual light/dark switch for the whole app (it follows the system), playback behavior (see `multitrack-web-audio-playback`), the part card's internal design and the accessibility pass on its controls (see `accessible-part-mixer-controls`), synthesis, PWA install, and following the score with a playback cursor.

## Capabilities

### New Capabilities

- `app-layout`: how the app's surfaces (top bar, status, part list, score, transport bar) are arranged and sized for phone portrait, phone landscape and desktop, including safe areas, viewport filling and the empty state.
- `visual-theme`: the token-based visual system, light and dark schemes, contrast and motion rules that every surface uses.

### Modified Capabilities

None. The transport bar's placement (docked at the bottom in every layout) is an `app-layout` requirement, so this change does not edit `playback-transport` from `multitrack-web-audio-playback`.

## Impact

- Code: new `src/theme/` (tokens, theme, color-scheme hook); new `src/components/AppShell/`, `TopBar`, `StatusArea`, `EmptyState`, `ScorePane`; `App/index.tsx` slimmed to composition; `src/index.css` and `App/App.css` replaced; `OpenSheetMusicDisplay` converted to a function component with a `ResizeObserver`; `index.html` and `public/` icon.
- Tests: component tests for the shell's layout choice; Playwright layout scenarios at the three reference viewports and on emulated iPhone/Pixel in both orientations; axe scans.
- Depends on `e2e-browser-tests` for the browser suite and on `multitrack-web-audio-playback` for the transport bar; tokens and the shell can start in parallel with the latter. The suite's page object is updated for the new shell, and the full-lane pipeline scenarios must keep passing.
