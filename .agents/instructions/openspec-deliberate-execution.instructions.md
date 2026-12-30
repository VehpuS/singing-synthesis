---
description: 'Use when implementing or continuing OpenSpec changes, especially during /opsx:apply or when reading openspec/changes task, design, proposal, and spec files. Enforces batched execution of related subtasks, test coverage, one commit per batch, opt-in review checkpoints, and manual verification.'
applyTo: 'openspec/changes/**/*.md'
---

# OpenSpec Deliberate Execution

- Default unit of work: a batch of one or more related unchecked subtasks, such as `3.1` and `3.2`, that make sense as one commit.
- Before editing, identify the next batch, the owning code surface, and the narrow validation that will falsify the plan.
- Ask the user before editing if a nontrivial choice in API shape, naming, UX, styling, data model, or architecture is not already decided by the artifacts or nearby code, or in case the spec docs are ambiguous / missing design guidance.
- After deciding on implementation strategy, update the subtask description in `tasks.md` to reflect the detailed plan, including sub-steps and any relevant design or UX notes. If necessary, update other artifacts such as `design.md`, `spec.md`, or `proposal.md` to clarify the plan, checkpoint with the user before proceeding.
- Add automated tests for new behavior in the same slice. If automation is impractical, say why and ask before leaving the gap.
- When the batch is complete and validated, check its boxes in `tasks.md` and commit it, then go on to the next batch.
- Park, don't chase: any unrelated bug, finding, idea, improvement, or implementation question met while implementing or browser testing a subtask is not addressed in that slice. Record it as a follow-up subtask in `tasks.md` under a `## Follow-ups` section placed after the planned tasks (and before any archive step), with a one-line description, where it was seen, and the repro or scenario if any. Mention it in the end-of-work report (or at a checkpoint, if checkpoints are on) so the user can reprioritize. Only work on it when it blocks the current subtask; then say so and ask first.
- Follow-ups are done after the planned tasks, one at a time through the same loop, and before the change is archived. Do not archive a change with unchecked follow-ups unless the user explicitly drops or defers them (note where in `tasks.md`).
- Checkpoints are opt-in: pause after a batch only when the user asked for checkpoints. Suggest one when a batch touches playback, device behavior (phones, orientation, iOS Safari), or synthesis, and list the manual tests those need in the report.
- Use `openspec-incremental-implementation` for the execution loop and `implementation-checkpoint` for an opted-in pause and handoff.
