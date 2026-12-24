# Design context: MusicXML Singer

Read by the design skills (`design-audit`, `ui-consistency`, `laws-of-ux`, `ui-mocks`, `apple-hig`, `music-app-ui`). Keep it to facts and agreed rules. Mark unknowns `TODO`.

The rules below were moved here from this repo's own copies of those skills, which the shared versions from VehpuS/skills replaced.

## Product and users

- What the app does: `musicxml-singer-with-oddvoices/` is a static Vite + React + MUI web app (GitHub Pages) that turns a MusicXML choir score into one synthesized voice per part, with oddvoices or Sinsy.
- Who uses it, and where: choir singers learning a part, on a phone or a desk. TODO: confirm.
- The main tasks: upload a score, hear each part, mute or solo parts, follow the score, edit lyrics, download audio.
- The feel it should have: TODO, in the owner's words.

## Platforms and frames

| Frame           | Size       | Notes                                        |
| --------------- | ---------- | -------------------------------------------- |
| Phone portrait  | 390 × 844  | Playwright project `chromium-phone-portrait` |
| Phone landscape | 844 × 390  | `chromium-phone-landscape`                   |
| Desktop         | 1440 × 900 | `chromium-desktop`                           |

CI runs the same frames in WebKit. Platform conventions: web defaults, with Apple HIG where it applies (`apple-hig` has the web counterparts of native patterns). Accessibility target: WCAG 2.2 AA, 44 × 44 CSS px touch targets, usable at 200% text zoom, light and dark themes, axe scans in the browser tests.

## Design system

- Tokens and theme: `musicxml-singer-with-oddvoices/src/theme/` (`tokens.ts`, the MUI theme, `contrast.ts`, the score's appearance)
- Global styles: `musicxml-singer-with-oddvoices/src/index.css`, `musicxml-singer-with-oddvoices/index.html` (viewport meta, theme color)
- Layout hooks: `musicxml-singer-with-oddvoices/src/layout/`
- Component library: MUI 5. Avoid `sx` props that hard-code colors, sizes or offsets; use the tokens.
- Icon set: `@mui/icons-material` (`PlayArrow`, `Pause`, `Stop`, `VolumeUp` / `VolumeOff`, `Headphones`, `Download`, `Lyrics`, `Edit`, `MoreVert`, `UploadFile`).
- The UI rules in `CLAUDE.md` (layout with `useLayout()`, tokens, motion and colour scheme, checks) apply to every change.
- Rules agreed so far:
  - Labels: `Play`, `Pause`, `Stop`, `Seek` (transport); `Mute <part>`, `Solo <part>`, `<part> volume` (mixer); `Download audio (.wav)`, `Download JSON` (downloads); `Edit lyrics`, `Restore generated lyrics` (lyrics). Pick one word for one intent and use it everywhere.
  - Solo is a headphones glyph or an `S` toggle, accent fill only while soloed, never the speaker icon. Mute is a slashed speaker while muted. Both use `aria-pressed` and name the part.
  - In overflow menus, part actions (play-related, then edit) come before downloads and debug views; destructive actions come last.
  - A control keeps its icon, label and order in all three frames; only placement and density change.
  - Every part card has the same anatomy, whether it is ready, generating or failed.
  - A UI change that adds or renames a control updates the Help guide (`src/help/guide.ts`); its test fails otherwise.

## Surfaces

All under `musicxml-singer-with-oddvoices/src/components/`.

| Surface                | Files                                                          | Notes                                       |
| ---------------------- | -------------------------------------------------------------- | ------------------------------------------- |
| App shell              | `App/`, `AppShell/`, `TopBar/`, `SkipLinks/`, `LicenseFooter/` |                                             |
| Empty state and upload | `EmptyState/`, `UploadButton/`                                 |                                             |
| Transport              | `TransportBar/`                                                | keyboard shortcuts in `useTransportKeys.ts` |
| Part cards and mixer   | `Part/`                                                        | lyrics, downloads, voice choice             |
| Score                  | `ScorePane/`, `OpenSheetMusicDisplay/`, `ScoreSkeleton/`       |                                             |
| Status and errors      | `StatusArea/`                                                  |                                             |
| Dialogs and guides     | `LanguageDialog/`, `PhonemeGuide/`, `AboutSection/`            |                                             |

## States to check

First load (app and default voice loading), empty (no score), score uploaded with parts generating, all parts ready, playing (transport and per-part controls visible), score open, lyrics editing, errors (voice failed to load, synthesis failed). Also the on-screen keyboard over the lyrics editor and safe areas in phone landscape.

## Mocks

- Folder: each OpenSpec change keeps its own in `openspec/changes/<change>/mockups/` (for example `responsive-layout-and-design-tokens`). See the `ui-mocks` skill.

## Running the app for a walkthrough

- Start: `npm run dev:skip-oddvoices` in `musicxml-singer-with-oddvoices` (Vite only; `npm run dev` also builds the WebAssembly modules and needs `emcc`).
- Sample scores: `e2e/fixtures/index.ts` and `src/samples/`.
- Browser tests that drive these screens: `musicxml-singer-with-oddvoices/e2e/` (see its README).

## Out of scope for design work

Change only with the user's approval of a behavior change:

- MusicXML parsing in `src/musicXmlParsing/`
- the oddvoices JSON conversion in `src/oddVoiceJSON/` (its tests pin the output)
- the synthesis workers, clients and hooks in `src/oddvoices/`, `src/sinsy/` and `useGenerateAudio`
- the playback engine's timing and audio graph, unless the change is about playback
- the C++ / WebAssembly builds and the GitHub Pages deploy workflow

## Companion skills

`music-app-ui`, `apple-hig`, `laws-of-ux`, `ui-consistency`, `modern-web-guidance`, `mobile-web-runtime-debugging` (browser-only failures).

## What emulation cannot show

Real iPhone and Android audio (output routing, the silent switch, interruptions, background playback), lock-screen controls through the Media Session API, the software keyboard, notches, screen readers.
