---
name: check-changes
description: Run the formatting, type, test, browser and spec checks that apply to the current edits, then read the diff. Use after finishing a task, before saying work is done, before every commit, and when a pre-commit hook or CI check fails.
metadata:
  version: "1.0.0"
  source: https://github.com/VehpuS/skills
---

# Check changes

The commands come from the project, not from this skill. Read the `Commands` or `Checks` section of the project's `CLAUDE.md` or `AGENTS.md`, then its `package.json` scripts, `Makefile`, `pyproject.toml` or CI workflow. If the project has no single command that runs formatting, types and tests together, tell the user and suggest adding one.

| When | Run |
|---|---|
| Any code change | the formatter, then the project's combined check (formatting, types, lint, unit tests) |
| UI, browser tests, API routes, schemas or response fields | the browser or end-to-end tests |
| Date or time logic | the tests under two time zones, for example `TZ=Asia/Jerusalem` and `TZ=America/Los_Angeles` |
| Work on an OpenSpec change | `openspec validate <change>`, and the scenario check from the `acceptance-tests` skill |
| Before verifying or archiving a change | everything above, with the scenario check in `--final` mode |

Run the formatter first. The rest are independent unless the project says otherwise.

A pre-commit hook usually skips the slow checks, such as browser tests. Run those yourself when the table calls for them.

## Read the diff

Before calling the work done, read `git diff` and check that:

- every change belongs to the current task. Move anything else to a follow-up with the `park-follow-up` skill.
- the code follows the patterns around it and the rules in `CLAUDE.md`. A formatter only settles layout, not naming, structure or comments.
- types or schemas that are copied by hand between packages still match.

## When a check fails

- Fix the cause. Do not skip or weaken a test, and do not commit with `--no-verify` unless the user asks for it.
- If it already failed before your change, confirm that and tell the user. Do not fix it silently.
- In your report, list what you ran and the result, and anything you did not run and why.
