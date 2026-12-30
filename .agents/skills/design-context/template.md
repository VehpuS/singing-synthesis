# Design context: <app name>

Read by the design skills (`design-audit`, `ui-consistency`, `laws-of-ux`, `ui-mocks`, `apple-hig`, `music-app-ui`). Keep it to facts and agreed rules. Mark unknowns `TODO`.

## Product and users

- What the app does, in one or two sentences:
- Who uses it, and where (on a phone between rehearsals, at a desk, on a shared screen):
- The main tasks, most frequent first:
- The feel it should have (calm, dense, playful), in the owner's words:

## Platforms and frames

| Frame | Size | Notes |
|---|---|---|
| Phone portrait | 390 × 844 | |
| Phone landscape | 844 × 390 | |
| Desktop | 1440 × 900 | |

Change the table when the app ships on other frames (tablet, TV, watch, native iOS or Android). Platform conventions to follow: (Apple HIG for iPhone and iPad, Material on Android, web defaults). Accessibility target: WCAG 2.2 AA, 44 × 44 px touch targets, usable at 200% text zoom, light and dark themes.

## Design system

- Tokens and theme: `<path>` (colors, type scale, spacing, radius, motion)
- Global styles: `<path>`
- Component library or UI kit, if any:
- Icon set:
- Rules agreed so far (one line each, newest last):

## Surfaces

The audit units, each with the files that own it.

| Surface | Files | Notes |
|---|---|---|
| App shell (header, navigation, page frame) | `<path>` | |
| <screen or area> | `<path>` | |

## States to check

The states a walkthrough or mock should show, for each surface that has them: first load, empty, loading, full, error, offline, and the app's own (playing, recording, editing).

## Mocks

- Folder: `<path>` (see the `ui-mocks` skill)
- Gallery: `<path>/index.html`

## Running the app for a walkthrough

- Start: `<command>`, then open `<url>`
- Seed or sample data: `<command or file>`
- Browser tests that drive these screens: `<path>`

## Out of scope for design work

Code that design changes must not touch unless the user asks for a behavior change:

- `<path>`: <why>

## Companion skills

Skills to consult for this app: (`apple-hig`, `music-app-ui`, `modern-web-guidance`, `laws-of-ux`)

## What emulation cannot show

Checks that need a real device or a person: (real iPhone audio, the software keyboard, notch and safe areas, screen readers)
