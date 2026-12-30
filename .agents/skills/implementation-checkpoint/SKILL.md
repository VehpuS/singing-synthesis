---
name: implementation-checkpoint
description: 'Opt-in pause after a validated implementation batch, to collect feedback, coordinate manual testing and agree on the commit. Use only when the user asked for checkpoints, reviews or manual testing between steps, in this session or in the project instructions. Without that ask, keep working and only suggest it.'
metadata:
  version: "1.0.0"
  source: https://github.com/VehpuS/skills
---

# Implementation Checkpoint

A checkpoint stops the work until the user answers, so it is opt-in. Use it when:

- the user asked for checkpoints, step-by-step review or manual testing between steps, in this session
- the project's `CLAUDE.md` or `AGENTS.md` asks for them

Otherwise do not pause. You may suggest a checkpoint once, in a sentence, when the batch changed something only a person can verify (a real device, audio, payments, a third-party account), and then carry on unless the user takes it up. The user can turn checkpoints off again at any time.

## Procedure

1. Make sure the batch is validated: the `check-changes` skill has run, and editor diagnostics or the narrowest typecheck are clean for every touched file.
2. Summarize the batch:
   - the tasks it covers
   - the key files changed
   - the automated tests or validation that ran
   - the remaining risk or manual test need
3. List any follow-ups parked during the batch with the `park-follow-up` skill, with their ids, so the user can reprioritize them.
4. Ask for feedback on the implementation.
5. If the batch benefits from manual verification, suggest 1-3 direct test steps and ask for a pass or fail report.
6. Propose a focused commit message for the batch and ask whether to commit. Commit only after the user agrees, after checking with `git status` that only the batch is included.
7. If the user reports issues or rejects the batch, reopen it, fix it, and rerun the same validation before proposing the commit again.
8. Start the next batch only after the user answers, or after they switch checkpoints off.

## Output Template

```md
### Checkpoint

- Tasks: <ids and titles>
- Validation: <tests or checks>
- Follow-ups parked: <ids and one-liners, or none>
- Manual verification needed: <yes or no, plus steps if yes>
- Suggested commit: <message>

Continue, revise, or commit?
```
