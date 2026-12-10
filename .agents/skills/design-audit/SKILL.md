---
name: design-audit
description: >
  UI and UX design audit for the MusicXML Singer web app
  (`musicxml-singer-with-oddvoices`). Use when tasks mention auditing the
  design, improving visual hierarchy, simplifying the interface, mobile
  portrait or landscape layout, desktop layout, the transport bar, part cards,
  the score viewer, the upload flow, or when the app should feel more
  intentional and accessible without changing core synthesis behavior.
---

# Design Audit for the MusicXML Singer

Adapted from the `design-audit` skill of
[VehpuS/choir-lms](https://github.com/VehpuS/choir-lms). Be exacting about
hierarchy, spacing, typography, color, motion, and surface discipline. Preserve
product behavior (MusicXML parsing, part splitting, synthesis, downloads)
unless the user explicitly approves a behavior change.

The primary audit surface is `musicxml-singer-with-oddvoices/src/components`.

## Startup: Smart Project Discovery

Before forming an opinion, discover and internalize the current design context.
Search in three tiers and stop when you have enough.

### Tier 1: Exact File Search

Read these first when they exist and are relevant:

- `README.md` and `musicxml-singer-with-oddvoices/README.md`
- `CLAUDE.md`
- `musicxml-singer-with-oddvoices/src/theme/` (design tokens and the MUI theme, once added)
- `musicxml-singer-with-oddvoices/src/index.css`
- `musicxml-singer-with-oddvoices/index.html` (viewport meta, theme color)
- `musicxml-singer-with-oddvoices/src/components/App/index.tsx` (the shell)
- `musicxml-singer-with-oddvoices/src/components/MediaControls/` (or its successor, the transport bar)
- `musicxml-singer-with-oddvoices/src/components/Part/` (part cards, lyrics, downloads, voice select)
- `musicxml-singer-with-oddvoices/src/components/OpenSheetMusicDisplay/`
- `musicxml-singer-with-oddvoices/src/components/UploadButton/`
- the active OpenSpec change under `openspec/changes/` that owns the UI work

### Tier 2: Pattern Fallback

If Tier 1 is incomplete, search for these patterns:

- `musicxml-singer-with-oddvoices/src/**/*theme*`
- `musicxml-singer-with-oddvoices/src/**/*.css`
- `musicxml-singer-with-oddvoices/src/components/**/index.tsx`
- `sx={` props that hard-code colors, sizes or magic offsets
- the skills `laws-of-ux`, `ui-consistency`, `music-ui-iconography`,
  `apple-hig-ios` and `modern-web-guidance`

### Tier 3: Live App Walkthrough

Run the app (`npm run dev` in `musicxml-singer-with-oddvoices`, or the
Playwright scenarios once they exist) and inspect at least these states, each
at **phone portrait (390 × 844)**, **phone landscape (844 × 390)** and
**desktop (1440 × 900)**:

- first load (app and default voice loading)
- empty state (no score uploaded)
- score uploaded, parts generating
- all parts ready, nothing playing
- playing, with the transport bar and the per-part controls visible
- score viewer open
- lyrics editing
- an error state (voice failed to load, synthesis failed)

Capture first-impression issues, navigation clarity, density, rhythm, and
whether the app feels like one system. Also check: the on-screen keyboard over
the lyrics editor, safe areas on a notched phone in landscape, and 200% text
zoom on desktop.

After discovery, summarize what you found and what context is still missing
before presenting recommendations.

## Audit Protocol

### Step 1: Full Audit

Review each surface against the 15 audit dimensions.

Recommended audit units for this repo:

- shared shell (header, status, page frame)
- upload / empty state
- transport bar (play, pause, stop, seek, position)
- part list and part cards (mixer controls, voice, downloads, lyrics)
- score viewer
- about / license / phoneme guide

Load `references/audit-dimensions.md` for the scoring criteria.

### Step 2: Apply the Jobs Filter

For every finding, decide whether the element should be removed, simplified, or
elevated.

Load `references/jobs-filter.md` for the checklist.

### Step 3: Compile a Phased Plan

Organize findings into:

- Phase 1: critical hierarchy, usability, consistency, accessibility, or responsiveness issues
- Phase 2: refinement of spacing, typography, color, alignment, and iconography
- Phase 3: polish in motion, empty states, loading states, and dialog presentation
- design-system updates: shared tokens, shell rules, component variants, or deprecated patterns
- implementation notes: exact file, exact component, exact property, and old value to new value when practical

Load `references/design-rules.md` while writing the plan. For anything larger
than a single slice, write the plan as an OpenSpec change (`openspec-propose`).

### Step 4: Wait for Approval

Do not implement broad visual changes without presenting the phased plan first.
If the user asked for implementation immediately, still present a compact audit
summary and keep the first implementation pass to the approved phase or the
explicitly requested surface.

## Scope Discipline

Keep the work visual unless the user clearly asks for behavior changes.

Touch:

- layout, spacing, typography, color, and component styling
- motion and presentation polish
- accessibility improvements tied to the UI surface
- copy changes that clarify the interface without changing the product flow

Do not touch by default:

- MusicXML parsing (`src/musicXmlParsing/`)
- the MusicXML → oddvoices JSON conversion (`src/oddVoiceJSON/`)
- the synthesis worker and client (`src/oddvoices/`)
- the C++ / WebAssembly build

Load `references/scope-discipline.md` for examples and the decision tree.

## After Implementation

After each approved phase:

1. Run focused validation for the touched surface (`npm test`, `npm run lint`,
   `npx tsc --noEmit`, and the browser scenarios when present).
2. Summarize the before and after effect in surface-level terms, with
   screenshots at the three reference viewports.
3. Record durable design rules in the owning OpenSpec spec, or in `CLAUDE.md`
   when they apply across the app.
4. Update `README.md` only if the change alters repo structure, workflow
   expectations, or the documented product direction.
5. Flag remaining unapproved phases instead of rolling straight into them.

Load `references/post-implementation.md` for the full closeout protocol.

## Reference Loading Strategy

Load references on demand:

| Step                      | Load                                |
| ------------------------- | ----------------------------------- |
| Starting audit            | `references/audit-dimensions.md`    |
| Filtering findings        | `references/jobs-filter.md`         |
| Writing the plan          | `references/design-rules.md`        |
| Handling gray areas       | `references/scope-discipline.md`    |
| Closing an approved phase | `references/post-implementation.md` |

When the audit includes platform pattern choices, playback icons, modern
HTML/CSS techniques, or cognitive friction reduction, also consult:

- `apple-hig-ios` (iOS Safari and home-screen expectations)
- `music-ui-iconography`
- `laws-of-ux`
- `modern-web-guidance`
