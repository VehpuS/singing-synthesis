---
name: ui-consistency
description: "Make equivalent controls look, read and behave the same across an app's screens and frames. Use when requests mention consistency, standardization or parity, unifying button order, labels or styles, overflow menus, icon meaning, disabled and selected states, or matching behavior between screens or between phone and desktop."
metadata:
  version: "1.0.0"
  source: https://github.com/VehpuS/skills
---

# UI consistency

Users should not relearn a control when they move between screens, or between phone and desktop. Adapted from the `ui-consistency` skills of choir-lms and singing-synthesis; the surfaces and files to compare now come from the project's design context (see `design-context`).

## Scope

- button order and grouping
- action names and copy
- icon meaning and icon-only controls
- overflow menu structure and order
- disabled, pressed and selected states
- touch targets and accessibility parity

Do not change domain logic unless it is needed to make inconsistent controls equivalent.

## Baseline standards

### 1. Primary and secondary actions

- One primary action per view, visually dominant.
- Lower-frequency actions behind an overflow menu where the platform does that.
- In rows of the same kind, controls keep the same order.

### 2. Action names

- The same intent has the same label everywhere. Pick one of synonyms (`Upload file` or `Open score`, not both) and record it in the design context's rules.
- Labels name the action and, where needed, its object (`Download audio`, `Mute Alto`).

### 3. Icons

- One icon per intent across the app (see `music-app-ui` for media and music icons).
- Every icon-only control has an accessible name.
- Icons in one control group share size and weight.

### 4. Overflow menus

- The trigger sits in the same place on comparable surfaces.
- Order is predictable: the item's main actions, then edit, then share and export, then debug or advanced, destructive last.

### 5. States

- Disabled looks and behaves the same everywhere (visual treatment plus disabled semantics).
- Pressed feedback is the same for similar controls.
- Selected and toggled states are explicit and not shown by color alone.

### 6. Layout parity

- A control keeps its icon, label and order in phone portrait, phone landscape and desktop; only placement and density change.
- Items of one kind have the same anatomy in every state (ready, in progress, failed).

## Protocol

1. **Map the surfaces.** List comparable surfaces from the design context and search them for labels, icons, menus and state handling (`aria-label`, `aria-pressed`, `disabled`, menu components). Build a table of mismatches before editing.
2. **Pick the canonical pattern** from the majority or the shared component. When the choice is a matter of taste, or icon meaning is unclear, ask before broad changes, and show the options as an HTML mock with `ui-mocks`.
3. **Apply minimal edits.** Change only what is inconsistent. Extract a shared component or constant when duplication caused the drift.
4. **Validate** with `check-changes` and the browser tests for the touched screens.
5. **Report** what was standardized, which surfaces changed, and which inconsistencies were deferred, and add the canonical choices to the design context's rules.

## Done

- Equivalent actions share label text, icon and order.
- Equivalent controls match in disabled, pressed, selected and accessibility behavior.
- The canonical choices are written down in the design context.
- Checks pass.
