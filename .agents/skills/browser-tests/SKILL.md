---
name: browser-tests
description: Write, run and debug browser tests (Playwright or similar) that drive the real app. Use when a change affects what users see or do, when a browser bug should be reproduced first, when a spec scenario needs a real browser, when asked whether a flow has browser coverage, or when a browser test fails or is flaky.
metadata:
  version: "1.0.0"
  source: https://github.com/VehpuS/skills
---

# Browser tests

Browser tests drive the real app in a real browser. They are the slowest kind, so write them for spec scenarios and main user flows, and cover variations in server, unit and component tests.

## First, read the project's setup

The commands, folders and helpers are the project's. Find them in the `Commands` section of `CLAUDE.md` or `AGENTS.md`, the browser suite's own README (`e2e/README.md` or similar) and the Playwright config. Look for:

- how to install the browser and run the suite, one file and one test
- the fixture or page object that starts the app with known data, and the builders for that data
- lanes or tags (a fast default lane, a slow or full lane, a lane against a deployed build)
- the viewports or device projects the project tests on
- ports, and whether runs can overlap

If the suite has none of these yet, say so, and suggest a fixture that starts the app with its own data for each test.

## When to use it

- **A bug seen in the browser:** reproduce it as a failing test first, fix the code, keep the test as the regression test (see `fix-bug`).
- **New or changed user-visible behavior:** add or extend a test in the same change.
- **"Is this covered?":** search the suite's README and test names before answering.

## Write one

1. Copy the shape of the nearest existing test. One file per area and behavior.
2. Start from the project's fixture, so each test gets fresh data and nothing leaks between tests. Seed with the project's builders, not inline objects.
3. Drive the app through the page object when the project has one; change the page object when the UI changes.
4. Find elements by role, label and visible text. Names match as substrings and ignore case, so add `exact: true` when one name contains another. Add an accessible name to the app only when none exists, and never invent test ids.
5. Assert what the user sees **and** what the app saved, through the fixture's way of reading stored data.
6. Wait for conditions with `await expect(locator)...` or the project's wait helpers, never with fixed delays. If a test needs a long timeout, the locator is usually wrong.
7. For dates, compute relative to today with local date parts, or test a fixed "today" below the browser layer.
8. For layout, set the viewport and assert what matters, such as no horizontal scrolling, rather than comparing screenshots.
9. Declare everything the app fetches. A test that reaches the network by accident is a flaky test.

## Run and debug

- Run a new test several times (`--repeat-each=5` or more) before relying on it.
- A failed Playwright test leaves a trace: open it with `npx playwright show-trace <trace.zip>`.
- Collect page errors and console output, and assert there are none unless the test expects them.

## Flaky tests

Do not add retries or longer timeouts. Repeat the test with `--repeat-each=10`, find the race, and treat it as a bug: it may be in the app.

## Limits

Emulation does not reproduce real devices: iOS and Android audio, native playback, touch latency, the software keyboard. Say what a test cannot cover instead of claiming coverage, and list the manual check that would.

A bug met while writing a test that the current task does not need goes to `park-follow-up`.
