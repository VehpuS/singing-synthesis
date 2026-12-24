---
name: design-context
description: Create, read or update the project's design context file, the one place that tells the design skills what this app is, who uses it, which screens and devices it has, where its design tokens live, how its mocks are made and which code design work must not touch. Use before any design audit, UI change, mock or consistency pass when the file is missing or stale, and whenever a design decision should outlast the conversation.
metadata:
  version: "1.0.0"
  source: https://github.com/VehpuS/skills
---

# Design context

The design skills here (`design-audit`, `ui-consistency`, `laws-of-ux`, `ui-mocks`, `apple-hig`, `music-app-ui`) hold no facts about any one app. They read them from the project's design context file, so the same skills install unchanged in every project.

## Find it

1. The path named in the project's `CLAUDE.md` or `AGENTS.md`.
2. Otherwise `docs/design-context.md`.

## Create it

When it is missing, copy [`template.md`](template.md) to `docs/design-context.md` and fill it in from the repo:

- the README, `CLAUDE.md`, OpenSpec `config.yaml` and specs for the product, users and rules
- the theme or token files, global CSS and the app shell for tokens and surfaces
- the routes, screens or component folders for the surfaces and their files
- the browser tests and CI for the devices and viewports already covered
- existing mocks, if any

Write only what the repo shows. Mark everything you could not find as `TODO`, and ask the user about the parts that are a matter of taste or product direction: who the users are, the feel the app should have, which platform conventions it follows. Do not invent those.

Add one line to `CLAUDE.md` pointing to the file, so every session finds it.

## Keep it current

- After a design decision is agreed, record the rule in the file (or in the owning OpenSpec spec, with a link from the file).
- When a screen, token file or mocks folder moves, update the paths.
- Keep it short: facts and rules a design session needs, not a design history.
