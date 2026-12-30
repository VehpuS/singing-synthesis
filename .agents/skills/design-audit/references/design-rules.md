# Design rules

Use these rules to turn findings into a plan. The design context may add rules of its own; those win where they differ.

| # | Rule | Core test |
|---|---|---|
| 1 | Simplicity is structural | Can a decorative layer, extra card or redundant sentence go without losing meaning? |
| 2 | One shell, one system | Does the shared shell own the main gutter and chrome, instead of each screen inventing its own frame? |
| 3 | Hierarchy beats decoration | Is the primary action clear through placement, size and spacing before color or ornament? |
| 4 | Consistency is visible | Would the same component look and behave the same everywhere it appears? |
| 5 | Dense content stays readable | Does the polish keep the main content fast to scan? |
| 6 | Modal surfaces are intentional | Does every dialog, menu, sheet or drawer belong to one family? |
| 7 | Native feel wins | Between a clever custom pattern and a native-feeling one, does the app pick the native one? |
| 8 | No cosmetic change without reason | Is each styling change justified by clarity, consistency, accessibility or platform fit? |
| 9 | Seen before built | Does every change to layout or hierarchy have a mock that was agreed? |

## Common violations

- nested radii and padding that fight the shared shell
- one-off colors instead of tokens
- every card treated as a hero card
- polish that weakens list readability
- copy tone or button emphasis changed without a hierarchy reason
