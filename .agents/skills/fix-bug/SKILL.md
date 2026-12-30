---
name: fix-bug
description: Reproduce a bug with a failing test before fixing it. Use for every bug fix, whether the user reported it, a test or review found it, or it came up while implementing a change.
metadata:
  version: "1.0.0"
  source: https://github.com/VehpuS/skills
---

# Fix a bug

1. **Find the expected behavior.** Look in `openspec/specs/` and the active change's specs when the project uses OpenSpec, then in the README, docs and existing tests.
   - The spec covers it and the code disagrees: fix the code.
   - The spec asks for the behavior being reported: it is a spec change, not a bug. Ask the user.
   - Nothing covers it and the right behavior is a matter of opinion: ask the user.
2. **Fix it now or park it?** If you found it while implementing something else and it does not block the current task, use the `park-follow-up` skill and go back to the task.
3. **Reproduce it with a test.** Use the lowest layer that shows the real problem, with input as close to the report as possible. Name the test after the correct behavior, not the bug.
4. **Run the test and see it fail** with the reported symptom. If it passes, you have not reproduced the bug: do not touch the code yet. If you cannot reproduce it in a test, tell the user what you tried and ask before attempting a fix.
5. **Fix the cause** with the smallest change that makes the test pass. Leave the test as it was. Look for the same mistake in similar code.
6. Run the `check-changes` skill.

If an acceptance test should have caught the bug but did not, that test is wrong or too weak. Strengthen it instead of adding a second one.

When you report the fix, say what the test showed before and after it.
