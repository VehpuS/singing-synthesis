---
name: park-follow-up
description: Record a non-blocking bug or improvement as a follow-up task instead of acting on it right away, and work through the recorded follow-ups before the work is closed. Use when you notice something outside the current task while implementing, when the user says to park or defer something, when the planned tasks are finished, and before archiving an OpenSpec change or calling a pull request done.
metadata:
  version: "1.1.0"
  source: https://github.com/VehpuS/skills
---

# Park a follow-up

Follow-ups are done after the planned tasks and before the work is closed. Parking keeps the current diff about the current task.

## Park it, or stop?

Stop and tell the user, do not park, when:

- the current task cannot be completed correctly without it
- the spec or design is wrong, unclear or contradicts itself
- specified behavior would be dropped, reduced or left for later
- it risks losing or corrupting data, or exposes a security problem

Everything else is parked, including small improvements that would be quick to make now.

## Where it goes

1. With an active OpenSpec change: a `Follow-ups` section at the end of that change's `tasks.md`.
2. Otherwise: the follow-ups place the project's `CLAUDE.md` or `AGENTS.md` names.
3. Otherwise: a `FOLLOW-UPS.md` file at the repo root, one unchecked task per item; create it if it does not exist. Never only the pull request description or a plan, which are not in a checkout once the pull request merges.

## Record it

In `tasks.md`, number the section after the last planned section, and create it the first time:

```markdown
## 6. Follow-ups

Found during implementation. Do these after the planned tasks and before archiving.

- [ ] 6.1 Bug: Escape in the edit form also clears the search (`src/components/TaskItem.tsx`, found in 3.4); verify with a component test that fails first
- [ ] 6.2 Improvement: the two date helpers in `src/utils/dates.ts` overlap (found in 3.1); verify the existing tests still pass
```

Say what is wrong, where, which task it was found in and how to verify the fix. Someone without this conversation must be able to act on it. Then return to the current task without changing any code for the follow-up, and mention it in your next progress report.

In `FOLLOW-UPS.md` use the same lines without numbers, and check one off with its outcome when it is done, dropped or moved.

In `tasks.md` the entries are ordinary tasks, so `openspec list` counts them and the archive step warns while any are open.

## Work through them

When every planned task is done:

1. List the follow-ups for the user. Suggest which to do and which to drop or move, and let them decide.
2. Do the agreed ones in order. Use the `fix-bug` skill for bugs.
3. If one would change specified behavior, get the user's agreement and update the specs and acceptance tests before the code.
4. If one is too large for this change, propose moving it to a new change or issue. If the user agrees, create that first.
5. Check off a follow-up only when it is done. For one the user drops or moves, check it off and write the outcome on the line: `Dropped: <reason>` or `Moved to <change or issue>`.

Do not archive a change or call the work done while a follow-up is open.
