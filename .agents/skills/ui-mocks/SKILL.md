---
name: ui-mocks
description: Draw static HTML mocks of screens before building or changing UI, so the design can be seen and agreed before code. Use when proposing a new screen or flow, suggesting a UI fix from an audit, planning an OpenSpec change that touches UI, or when the user asks to see what something would look like. Mocks cover light and dark themes and phone portrait, phone landscape and desktop.
metadata:
  version: "1.0.0"
  source: https://github.com/VehpuS/skills
---

# HTML mocks

A mock is a plain HTML file that shows a screen with sample data. It opens in any browser with no build step, so anyone can look at it, compare options and agree before the app changes. Mocks show layout, content and hierarchy; they are not production code.

## When to draw one

- Before building a new screen or flow.
- With every UI fix you propose: one mock of today and one of the proposal, or the proposal with a note of what changed.
- When an OpenSpec change touches UI: the change's `design.md` links its mocks.
- When the user asks what something would look like, or two options need comparing.

Skip it for a fix that changes no layout, such as a wrong color token or a typo.

## Where they live

Read the project's design context (see the `design-context` skill) for its mocks folder and tokens. Without one, use `docs/mocks/` or, in an OpenSpec project, `openspec/mocks/`: one folder per change, outside the change folders so mocks stay put when a change is archived.

```
<mocks>/
  index.html      gallery: one row per screen, linking each mock
  mock.css        shared tokens and building blocks
  mock.js         theme and orientation switches, fit-to-window
  <change>/<screen>.html
```

## Starting a project's mocks

Copy `assets/` from this skill into the mocks folder, then:

1. Replace the tokens at the top of `mock.css` (colors for light and dark, radius, font) with the project's design tokens, so mocks look like the app.
2. Rename `index.html`'s title and table; delete the example row.
3. Copy `example.html` for each new screen.

`mock.js` adds **Light / Dark / Auto** and **Portrait / Landscape** switches to the note bar, remembers the choice, accepts `?theme=dark&orient=landscape` in the address for links and screenshots, and scales device frames down to fit narrow windows instead of cropping them.

## Drawing a screen

- Start each file with a `.mock-note` bar: what the screen is for, what the mock changes, and what it leaves out.
- Use the frames: `.phone` (390 × 844, landscape 844 × 390 via the switch) and `.desktop` (1200 wide). Show every frame the screen ships on.
- Show the states that matter, side by side: empty, loading, error, full, and the edge case the change is about.
- Use realistic sample data, made up. Never paste real people's data.
- Build from the shared classes (lists, rows, buttons, chips, sheets, tab bar). Add a class to `mock.css` when a pattern repeats; keep one-off styles out.
- Keep it static: no frameworks, no network, at most `mock.js`. Links between mocks are fine.
- Follow the project's design rules and the companion skills it names (`apple-hig`, `music-app-ui`, `laws-of-ux`). Touch targets stay 44 px or more, text stays readable at 200% zoom, and both themes keep WCAG AA contrast.

## Checking a mock

Open it in a browser at each frame and theme, or take screenshots with Playwright when a browser is available. Check that nothing is clipped at phone width, the landscape view's first screen holds the main action, and dark mode has no light-only colors left.

## After agreement

- Link the mocks from the change's `design.md`, or from the audit plan.
- Build to the mock. When the build has to differ, update the mock in the same change so the two agree.
- When a later change alters a screen, update its mock too.
