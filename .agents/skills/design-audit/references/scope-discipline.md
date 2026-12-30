# Scope discipline

Keep design work visual unless the user widens the scope.

## Touch

- shell, card and dialog styling
- spacing, typography and alignment
- icon and label treatments
- accessible names, hints and contrast fixes
- low-risk copy tightening for clarity

## Do not touch

The paths in the design context's **Out of scope for design work** list. Typical entries: parsing and file formats, domain logic and its pinned tests, the data layer, audio or rendering engines, the build and deploy pipeline.

## Decision tree

- Purely visual: proceed.
- Needs one new view prop or local UI state: proceed and note it.
- Changes data inputs, domain behavior, file formats, saved data or what a control does: stop and confirm scope.

## Asking

When a design implies a product decision, ask before designing for it: "This design would need [specific behavior change]. Should the scope include it?"
