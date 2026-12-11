# Design: Responsive layout and design tokens

## Context

See proposal.md (Why). The shell today is `App/index.tsx`: a `Paper` (max 800 px) holding a sticky score `Accordion` (300 px body), a sticky toolbar at `top: 50` with the upload button and the transport, the part list, then the About accordion and the license footer. Styling is MUI defaults plus `src/index.css` / `App.css` from the Vite starter. The transport bar comes from `multitrack-web-audio-playback` and the browser suite from `e2e-browser-tests`.

## Goals / Non-Goals

**Goals:**

- One shell that switches between three layouts by viewport size and keeps state across switches.
- Tokens as the only source of colors, type, spacing, radii and target sizes.
- A score viewer that is cheap to keep on screen during playback.

**Non-Goals:**

- Part card anatomy, mixer controls, overflow menus, lyrics dialog (`accessible-part-mixer-controls`).
- A playback cursor in the score, PWA install, user-selectable theme toggle.

## Decisions

### 1. Layout by size, from two media queries

`useLayout()` returns `portrait | landscape | desktop` from `(max-height: 499px) and (orientation: landscape)` and `(min-width: 900px) and (min-height: 500px)`, evaluated with MUI `useMediaQuery` (no SSR, so `noSsr: true` to avoid a first-frame flash). The shell renders the same components in different arrangements; part state lives above the shell, so switching layouts never remounts the parts' editors or the engine.

- _Alternative: user-agent detection._ Lost: a desktop window can be phone-sized and a tablet desktop-sized; size is what matters.
- _Alternative: CSS-only grid areas._ Partly used (grid areas within each layout), but the score's placement differs (dialog vs side pane vs main column), which is structure, not style.

### 2. Arrangement per layout

| Surface        | Phone portrait                                         | Phone landscape                                          | Desktop                                               |
| -------------- | ------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------------- |
| Top bar        | 56 px: title, status, Score, Upload                    | 48 px: title, status, Score, Upload                      | 64 px: title, status, Score toggle, Upload            |
| Part list      | full width, page scroll                                | own scroll region; full width, or 45% when score is open | right column 380–440 px, own scroll                   |
| Score          | dialog opened from Score; covers all but the transport | side pane (55%) beside the part list, own scroll         | main column, own scroll, shown by default when loaded |
| Transport      | docked bottom, 64 px + safe area                       | docked bottom, 56 px single row + safe area              | docked bottom, 72 px, centered max 960 px             |
| About, license | below the part list                                    | below the part list                                      | in a "About" dialog from the top bar overflow         |

The transport bar is at the bottom in every layout (Fitts: thumb zone on phones; matches desktop media players; one place to learn per `ui-consistency`). In phone portrait the score is a full-screen dialog rather than an inline pane, because a readable score needs the full width and an inline pane would push the parts away.

_Approved in task 1.2 ("Build it as shown", 2026-12-11), with one change from the first draft:_ in phone portrait the score dialog covers everything except the transport, which stays docked below it, so playback stays controllable while reading.

_Updated in task 3.5:_ the phone portrait transport is two rows (Back, Play, Forward, Stop and the time; then a full-width slider), about 104 px plus the safe area, not the mockup's single 64 px row. The mockup left Stop out in portrait, but the transport spec (`multitrack-web-audio-playback`) requires Stop on phones too, and four 44 px buttons, the time and a usable slider do not fit one row at 390 px. Phone landscape (56 px) and desktop (72 px) are one row as planned.

### 3. Viewport and safe areas

`index.html` gets `viewport-fit=cover` and `theme-color` metas for both schemes. The shell is a grid of `height: 100dvh` (fallback `100vh`); the top bar pads with `env(safe-area-inset-top/left/right)`, the transport bar with `env(safe-area-inset-bottom/left/right)`. `html, body` get the app background so overscroll never shows another color. The starter CSS (`index.css`, `App.css`) is deleted; `CssBaseline` (with `enableColorScheme`) replaces it.

### 4. Tokens and theme

`src/theme/tokens.ts` holds ramps and semantic roles (`bg`, `surface`, `surfaceRaised`, `text`, `textSecondary`, `accent`, `scorePage`, `scoreInk`, `danger`, `success`, `focusRing`), a type scale in rem, an 8 px spacing unit, radii (8, 12, 16), and `minTarget: 44`. The dark roles reuse choir-lms's Nocturne ramps (neutral 100–900, accent `#9184d9` family); the light roles are their counterparts on a near-white ground, checked to 4.5:1. `src/theme/index.ts` builds the MUI theme from tokens (palette, typography, shape, component defaults: `IconButton` min 44 × 44, `Slider` thumb hit area, focus-visible ring). Lint rule (`no-restricted-syntax` on hex/rgb literals in `sx` outside `src/theme/`) keeps one-off values out.

- _Alternative: MUI `CssVarsProvider` with `colorSchemes`._ Lost for now: still experimental in MUI 5 and touches every `styled` usage; a `prefers-color-scheme` switch on `ThemeProvider` is enough without a manual toggle.
- _Alternative: adopt choir-lms's dark-only look._ Lost: users print and read scores in daylight; following the system is the platform expectation (`apple-hig-ios`).

### 5. Score viewer

Rewrite `OpenSheetMusicDisplay` as a function component that creates OSMD once per container, loads when `file` changes, and re-renders on `ResizeObserver` width changes (debounced 150 ms, width-only). OSMD's own `autoResize` is turned off. The component is memoized so playback position updates never reach it.

### 6. Score dark mode

The score's appearance is `match | light | dark`, stored in `localStorage` (`scoreAppearance`), default `match`; `match` resolves from the same `prefers-color-scheme` query the theme uses. The resolved appearance is passed to the viewer, which takes its colors from tokens (`scorePage`, `scoreInk` per appearance; dark: Nocturne `neutral-900` page with `neutral-100` ink; light: black on white, ≥ 4.5:1). OSMD 1.8.6 draws every default element with the literal `#000000` (checked on every fixture), so the viewer's surface (`scoreSurfaceSx` in `src/theme/`) sets the page background and `color: scoreInk`, maps `[fill="#000000"]` and `[stroke="#000000"]` to `currentColor`, and sets the SVG's default fill to `currentColor`. Switching appearance is then a style change only: OSMD neither loads nor lays out the score again, and the scroll position stays. Elements drawn in any other colour on purpose (a coloured note, a future cursor) keep it, which an SVG-wide `filter: invert()` would not.

_Updated in task 4.3:_ the first plan used OSMD's color options (`darkMode`, `defaultColorMusic`, `defaultColorNotehead`, ...) and `render()`. Lost: OSMD applies the notehead colour only when it loads a score (its docs), so switching after load would have needed a reload, and every switch would have cost a full layout.

The "Score appearance" control is a three-option toggle in the score pane's header (desktop, landscape pane) and in the full-screen score dialog's header (portrait), named "Score appearance".

- _Alternative: always paper white._ Lost: a bright white page in a dark rehearsal room or on stage is glaring, and users asked for a dark score.
- _Alternative: CSS `invert()` filter on the rendered SVG._ Lost: inverts colours unpredictably, hurts anti-aliasing on some GPUs, and would fight a future coloured playback cursor.
- _Alternative: follow the app scheme with no override._ Lost: some singers prefer reading on a white page even in a dark app (and the reverse), so the choice is kept, with matching as default.

### 7. Status area and empty state

`StatusArea` derives one message from `isLoadingApp`, voice status, parts ready / total, and errors, rendered in a `role="status"` region (errors in `role="alert"` with Retry). `EmptyState` holds the primary upload button, the explanation, and "Try a sample" (loads `public/samples/satb-short.musicxml`, a copy of the e2e fixture; _changed in task 5.2_ from `test_music_sheets/chord-example.xml`, a one-part piano exercise, because a four-part choir score shows what the app is for). Desktop drag-and-drop is a `dragover`/`drop` listener on the shell that reuses the upload's file handler.

### 8. Mockup first

Before building, a static HTML mockup (`mockups/layouts.html`, tokens inlined) shows the three layouts in empty, generating, ready and playing states, in light and dark, including the score in all three appearances. It is the approval gate for the arrangement table above (task 1.1), as choir-lms did for its landscape layout.

## Risks / Trade-offs

- [`dvh` unsupported in old browsers] → `100vh` fallback first in the cascade.
- [OSMD render cost on rotation for long scores] → width-only, debounced re-render; e2e measures one render per resize.
- [Landscape side pane too narrow for a readable score on small phones] → the pane can be expanded to full width with a toggle; checked on a 667 × 375 viewport.
- [OSMD draws some elements (e.g. lyrics, dynamics, slurs) in a colour its options do not cover] → task 4.3 renders every fixture in `test_music_sheets/` and `src/oddVoiceJSON/tests/` in dark mode and checks no dark-on-dark element remains (pixel contrast check on the screenshot plus a scan of SVG `fill`/`stroke` values).
- [Light/dark from Nocturne may not hit contrast in light mode] → contrast is checked by unit test over token pairs and by axe in e2e.

## Migration Plan

Ship behind no flag; the shell replaces the old layout in one deploy. Rollback is a revert. No stored data.
