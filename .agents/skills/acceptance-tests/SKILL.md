---
name: acceptance-tests
description: Write acceptance tests from the scenarios in an OpenSpec change before writing any code for it. Use when starting or resuming implementation of a change, before the first code edit, when a spec scenario is added or changed, and when checking that the tests cover the spec.
metadata:
  version: "1.3.0"
  source: https://github.com/VehpuS/skills
---

# Acceptance tests first

The scenarios in `openspec/changes/<change>/specs/` are the acceptance criteria. Turn all of them into tests before the first code edit of the change.

## The scenario check

`scripts/check-scenarios.mjs`, next to this file, lists the scenarios that have no test. It needs Node 22 or later, also in a Python project.

```bash
node <this skill's folder>/scripts/check-scenarios.mjs <change>            # fails if a scenario has no test
node <this skill's folder>/scripts/check-scenarios.mjs <change> --final    # also fails if a test is still marked
```

It matches tests to scenarios by name:

- **JavaScript and TypeScript** (Vitest, Jest, Playwright): `describe('<requirement>')` containing `it('<scenario>')` or `test('<scenario>')`, with the exact strings. With nested suites, the innermost `describe` is the requirement. A test counts as marked when it or a `describe` around it uses `skip`, `fails`, `fail`, `failing`, `todo` or `fixme`, or an `x` prefix, or sets `skip`, `todo` or `fails` in its options object (`it('<scenario>', { skip: true }, fn)` as in `node:test` and Vitest, or after the callback as in older Vitest), or calls Playwright's `test.skip()`, `test.fail()` or `test.fixme()` in its body or its suite's body, even with a condition. Options passed in a variable or through a spread cannot be read, so they count as marked until written inline. `test.step` and titled hooks such as `test.beforeEach('setup', fn)` are not tests. Calls inside comments, strings and regular expressions are not tests. When the project has the `typescript` package installed, test files are read with its parser, and an annotation inside a named helper function counts only where the helper is called. Otherwise a heuristic scanner reads them, which can misread unusual syntax and lets an annotation in any helper mark its suite.
- **Python** (pytest): `class Test<Requirement>` containing `def test_<scenario>`, compared as lowercase words, so `Reject invalid due dates` > `Impossible date (31/02)` matches `TestRejectInvalidDueDates.test_impossible_date_31_02`. Functions outside a `Test` class match nothing. A test counts as marked when it or its class has `@pytest.mark.skip`, `skipif` or `xfail`, or the class or module sets `pytestmark` to one of them anywhere. Test functions nested inside other functions are not collected by pytest, so they match nothing. When a scenario has both a JavaScript and a Python test, one running test is enough.

It looks for tests in `**/*.{test,spec}.{ts,tsx,js,jsx,mjs,cjs}`, `**/test_*.py` and `**/*_test.py`, outside `node_modules` and virtual environments. Pass `--tests "<glob>,<glob>"` to narrow that or to point it elsewhere.

A browser suite with a harness of its own, without `describe` and `it` names (for example `runScenario({ steps })` with `pass('...')` checks), can name what a step checks in a comment on its own line, right above the check: `// scenario: <Requirement> > <Scenario>` (`# scenario: ...` in Python), and is passed with `--tests`. The check counts each marker as a running test, so put one only on a step that runs in CI and fails when the scenario breaks, and take it out when the step is skipped. Projects usually wrap it in a script, such as `"scenarios": "node .agents/skills/acceptance-tests/scripts/check-scenarios.mjs"` in `package.json`, or a `make scenarios` target.

## Write them

1. Run the scenario check to list the scenarios that have no test.
2. Write one test per scenario, at the outermost layer that shows the behavior. The project's `CLAUDE.md` usually says which layer is which. As a rule:
   - An API response or stored data: a server test that calls the app in process, with a fixed clock.
   - Something the user sees or does: a browser test.
   - Something a browser test cannot trigger reliably, such as a response arriving late: a component test.
3. Name them after the spec, so the check can match them. In JavaScript, use the literal strings; in Python, the same words as a class and function name:

   ```ts
   describe('Reject invalid due dates', () => {
     it('Impossible date', async () => { ... });
   });
   ```

   ```python
   class TestRejectInvalidDueDates:
       def test_impossible_date(self, client): ...
   ```

4. Take the inputs and expected results from the scenario, not from the design or from how you plan to build it. If the scenario does not say what to expect, ask the user. Do not choose for them.
5. Run the new tests and read each failure. It must fail because the behavior is missing, not because of a typo, a wrong selector or a setup error.
6. Mark each failing test as an expected failure: `it.fails(...)` in Vitest, `test.fail(...)` in Playwright, `@pytest.mark.xfail(strict=True)` in pytest. The suite stays green, so work can be committed task by task. Leave tests of behavior that already works unmarked.

## While implementing

- Before a task, find the marked tests it should satisfy. Add unit or component tests for its details, and see them fail first too.
- A marked test that starts passing makes the suite fail. Remove the marker then, and only the marker.
- Do not change an expectation to match the code. If the test is wrong, correct it from the spec. If the spec is wrong, stop and ask the user, then update the spec first and the test second.
- Do not use `skip`, `todo` or `fixme` to get past a failure.

## Done

The scenario check passes with `--final`: every scenario has a test and none is marked. The check only compares names, so also reread each scenario next to its test.
