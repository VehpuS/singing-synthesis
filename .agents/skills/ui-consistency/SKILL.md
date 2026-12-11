---
name: ui-consistency
description: "Enforce cross-surface UI consistency in the MusicXML Singer web app. USE WHEN requests mention consistency, standardization, parity, unifying button order/text/style, overflow menu alignment, icon semantics, or matching behavior across the transport bar, part cards, menus and dialogs. TRIGGERS: 'consistent UI', 'make this match', 'standardize buttons', 'same labels everywhere', 'cross-screen parity', 'overflow menu consistency', 'button order', 'icon consistency'."
---

# UI Consistency (MusicXML Singer)

Use this skill to keep interaction patterns, copy, and visual treatment consistent across related components in `musicxml-singer-with-oddvoices/src/components` (adapted from the choir-lms skill of the same name).

Primary goal: users should not relearn controls when moving between the transport bar, each part card, the score viewer and dialogs, or between phone and desktop layouts.

## Scope

Focus on:

- button order and grouping
- action naming/copy
- icon semantics and icon-only control behavior
- overflow menu structure and action ordering
- disabled/pressed/selected states
- touch-target and accessibility parity

Use companion skills when relevant:

- Invoke `music-ui-iconography` when choosing or normalizing playback/library icon semantics.
- Invoke `laws-of-ux` when consistency decisions involve reducing cognitive load, choice overload, or flow friction.

Do not change business logic unless required to make inconsistent controls equivalent.

## Baseline Standards

### 1. Primary vs secondary action pattern

- Keep one primary action visually dominant.
- Place lower-frequency actions behind overflow menus where applicable.
- For row-level controls, keep ordering stable within a pattern family.

### 2. Action label consistency

- Same intent must use same label across surfaces.
- Prefer these labels:
  - `Play`, `Pause`, `Stop`, `Seek` (transport)
  - `Mute <part>`, `Solo <part>`, `<part> volume` (mixer)
  - `Download audio (.wav)`, `Download JSON` (downloads)
  - `Edit lyrics`, `Restore generated lyrics` (lyrics)
- Avoid mixed synonyms for identical intent (for example `Upload file` vs `Open score`): pick one and use it everywhere.

### 3. Icon consistency

- Use one icon semantic per action intent across screens.
- Keep icon-only controls paired with accessibility labels.
- Preserve consistent icon size/weight in similar control groups.

### 4. Overflow menu consistency

- Use vertical ellipsis trigger placement consistently for comparable surfaces.
- Keep action ordering predictable:
  - primary part actions (play-related, then edit) before downloads and debug views
  - destructive actions last

### 5. State treatment consistency

- Disabled state must look and behave consistently (opacity + disabled semantics).
- Pressed feedback should be the same interaction style for similar controls.
- Selected/toggled states must be explicit and not color-only when possible.

### 6. Layout parity

- The same control keeps the same icon, label and order in phone portrait, phone landscape and desktop; only placement and density change.
- Every part card has the same anatomy, whether it is ready, generating or failed.

## Execution Protocol

1. Discover comparable surfaces first.

- Search for shared action labels/icons/order patterns in related components.
- Build a quick map of mismatches before editing.

2. Define canonical pattern.

- Pick the canonical ordering, labels, and visual treatment based on existing majority/shared patterns.
- If the canonical choice is ambiguous, ask before broad changes.
- If icon semantics are ambiguous, resolve them with `music-ui-iconography` before applying broad updates.

3. Apply minimal edits.

- Change only inconsistent parts.
- Prefer extracting shared helpers/constants when duplication causes drift.

4. Validate.

- Run `npx tsc --noEmit` in `musicxml-singer-with-oddvoices`.
- Run `npm test` and `npm run lint` there, and the browser scenarios when present.

5. Report deltas.

- List what was standardized and which surfaces were touched.
- Call out any intentionally deferred inconsistencies.

## Recommended Search Targets

- `musicxml-singer-with-oddvoices/src/components/**/*.tsx`
- `musicxml-singer-with-oddvoices/src/theme/**`

Useful grep patterns:

- `aria-label|aria-pressed|aria-describedby`
- `MoreVert|Menu|overflow`
- `Download|Upload|Edit|Restore`
- `disabled|sx=\{\{`

## Done Criteria

- Equivalent actions share the same label text.
- Equivalent part-card controls follow the same action order.
- Equivalent controls have matching disabled/pressed/accessibility behavior.
- Typecheck and tests pass.
