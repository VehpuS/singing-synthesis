# After an approved phase

## Close it

1. Run `check-changes` and the browser tests for the touched surfaces.
2. Summarize the visible changes by surface, with before and after screenshots at the frames the phase touched.
3. Name the rough edges left and the phases still waiting for approval.
4. Record any reusable rule in the design context, or in the owning OpenSpec spec with a link from the context.
5. Update the mocks if the build differs from them.

## Update other docs only when needed

- `README.md` only if the workflow or structure changed.
- Point out OpenSpec updates when the design shifts documented behavior.

## Comparison template

- Before: what felt unclear, dense, inconsistent or weak
- After: what is now easier to scan or understand
- Validation: the checks that confirm the slice is sound
