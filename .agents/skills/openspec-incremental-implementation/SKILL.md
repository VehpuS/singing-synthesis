---
name: openspec-incremental-implementation
description: 'Implementation loop for OpenSpec changes: build in small validated batches of related tasks, one commit each, without stopping for feedback unless the user asked for checkpoints. Use when running /opsx:apply or openspec-apply-change, implementing tasks from openspec/changes/**/tasks.md, or continuing a partly done change.'
metadata:
  version: "1.0.1"
  source: https://github.com/VehpuS/skills
---

# OpenSpec Incremental Implementation

Build a change the way a careful reviewer would want to read it: in small batches of related tasks, each one validated and committed before the next starts. Keep going on your own between batches. The loop is for the quality of the work, not for waiting on the user.

## Modes

- **Continuous (default):** run batch after batch until the change is done, then report once. Do not pause for feedback, manual testing or commit approval.
- **Checkpointed (opt-in):** after each batch, stop with the `implementation-checkpoint` skill and wait for the user. Use it only when the user asks for checkpoints, reviews or manual testing between steps, in this session or in the project's `CLAUDE.md`.

You may suggest checkpointed mode once, in a sentence, when a batch needs something only a person can check, such as a real device, audio, a payment or a third-party account. Do not switch to it unless the user says so. Without checkpoints, list those manual checks in the final report instead.

## Each batch

1. Load the change: proposal, design, specs and tasks, plus the controlling code and nearby tests.
2. If scenarios have no tests yet, use the `acceptance-tests` skill before the first code edit.
3. Pick the next batch: one or more unchecked tasks that belong together and make one reviewable commit. Prefer one numbered subtask; take several when they only make sense together. Name the tasks to yourself before editing, with the cheapest validation that would show the plan is wrong.
4. Implement the smallest change that completes the batch. Add or update automated tests for new behavior in the same batch, the narrowest that work. Use the `fix-bug` skill for bugs. If a behavior cannot be tested automatically, note the manual check for the final report.
5. Validate: narrow tests first, then the `check-changes` skill. If a touched file grows past the project's recommended length and the fix means moving code, use `code-move-checkpointed`.
6. If validation fails and the cause is inside the batch, fix it and rerun the same validation before widening scope.
7. Park anything outside the batch with the `park-follow-up` skill.
8. Check off the batch's tasks in `tasks.md`. In continuous mode, commit the batch with a message that names its tasks: one batch, one commit. In checkpointed mode, do not commit yet: hand off to `implementation-checkpoint`, which proposes the commit and commits once the user agrees.
9. Continue with the next batch.

After the planned tasks, work through the follow-ups the same way, as `park-follow-up` describes, before archiving the change.

## When to stop and ask, in either mode

- A decision about public API shape, naming, UX, styling, data model or architecture is not settled by the artifacts or nearby code, or the artifacts are ambiguous or contradict each other.
- The code and the artifacts disagree. Do not adjust either silently: recommend the artifact update and wait.
- A finding blocks the current batch and fixing it would widen scope.
- A step cannot be undone or reaches outside the repo, such as a migration on shared data, a deploy or a message to someone.

Once the user decides, write the decision into `tasks.md`, and into `design.md` or the specs where it belongs, then continue.

## Final report

- the batches and their commits
- what was validated, and anything not run and why
- manual checks still needed
- follow-ups parked, with their ids

## Guardrails

- Do not mark a task done before code, tests and validation line up.
- Do not treat tests alone as enough when the touched code has typecheck or lint targets.
- Do not fold unrelated tasks into a batch to save commits, and do not leave a batch uncommitted while starting the next.
