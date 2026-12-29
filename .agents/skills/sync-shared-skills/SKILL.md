---
name: sync-shared-skills
description: Keep installed copies of shared skills in step with the repo they come from. Check a project for shared skills that were edited locally, send the edits every project can use back to the source repo as a pull request, move project facts into CLAUDE.md or AGENTS.md, and roll a merged version out to the other projects. Use when the shared skills check fails, when you are about to edit a skill listed in skills-lock.json, before running skills update or install in a project, when the user improves a shared skill inside a project, and after a change to a shared skill merges.
metadata:
  version: "1.0.0"
  source: https://github.com/VehpuS/skills
---

# Keep shared skills in sync

A shared skill is one listed in the project's `skills-lock.json`. It has one home, the lock's `source` repo, and each project holds a pinned copy. An edit made to a copy helps no other project, and the next `skills update` or `skills install` overwrites it without asking, extra files included.

Skills that are not in the lock belong to the project or to a generator. Leave them alone here.

## The check

`scripts/check-shared-skills.mjs`, next to this file, fails when a locked skill was edited, lost or gained a file, or is missing. Run it from the project root (Node 22 or later):

```bash
node <this skill's folder>/scripts/check-shared-skills.mjs
```

It compares files with the hash in the lock through the pinned skills CLI. It needs npm, but never contacts the source repo, so it needs no token when that repo is private. It cannot tell whether a newer version exists, and an edited hash in the lock would hide an edit: never change `computedHash` by hand.

To add it to a project's CI, commit the installed skills and add this after the checkout and Node setup steps, with the folder the skills are in:

```yaml
- name: Shared skills match their pinned versions
  run: node .agents/skills/sync-shared-skills/scripts/check-shared-skills.mjs
```

## Send edits back

Also start here when the user asks to change a shared skill from inside a project: make the change in the source repo, not in the copy.

### 1. See what changed

Run the check first. Do not run `skills update` or `skills install` while an edit is unsaved. Then compare each edited skill with its pinned version:

```bash
skill=fix-bug                          # a name the check listed
copy=.agents/skills/$skill             # the folder the check listed
lock() { jq -r --arg skill "$skill" ".skills[\$skill].$1 // empty" skills-lock.json; }
home="$(mktemp -d)"
git clone -q "https://github.com/$(lock source)" "$home/repo"
git -C "$home/repo" worktree add -q --detach "$home/pinned" "$(lock commit)"
git diff --no-index "$home/pinned/$(dirname "$(lock skillPath)")" "$copy"
```

An older lock entry may have no `commit`. Take the original from the project's history instead: `git log -- "$copy"`. The history also says who made each edit and why; read it before you judge one.

If you cannot reach the source repo, go as far as step 2, then give the user the diff and how you sorted it. Do not look for another way in.

### 2. Sort every edit

Put each changed line or file in one group. Ask: would this be true and useful in a project with another stack, other names and another domain?

| Group | Example | Where it goes |
|---|---|---|
| **Every project** | a missing step, a wrong command, a clearer rule, a bug in a script | the source repo (step 3) |
| **This project** | its commands, paths, product names, viewports, known noise, a rule its team chose | the project's `CLAUDE.md` or `AGENTS.md`, under the heading the skill reads if it names one (step 4) |
| **Both** | "run `npm run e2e:ios` before pushing playback changes" | split it: the rule goes to the source ("run the project's device tests before pushing changes they cover"), the value stays in the project |
| **Neither** | an accident, a formatter's rewrite, a workaround that is no longer needed | dropped, and named in your report |

Ask the user when an edit contradicts what the shared skill says on purpose, or when you cannot tell a team's choice from a general improvement. A choice that suits one project can be wrong for the rest.

If the source is not a repo the user maintains (a third-party skill), send nothing there on your own. Keep the rule in the project's `CLAUDE.md` and restore the skill. Suggest a pull request to its owners when the edit fixes a real fault, and open it only if the user says so.

### 3. Open the pull request on the source repo

1. Look for work already there: open pull requests on that skill, and commits to its folder since the pinned one (`git -C "$home/repo" log --oneline "$(lock commit)..HEAD" -- "$(dirname "$(lock skillPath)")"`). The edit may be done already, or clash with a newer rule.
2. Branch from the source repo's default branch and make the change in its current files. Do not copy the project's folder over them: that would undo everything newer than the pin.
3. Write it for a reader who has never seen the project. No product names, paths, people, links to private systems or data from it. The source repo may have other readers than the project does.
4. Follow the source repo's own rules: raise the skill's version, run its checks, and add a test when the edit fixes a script.
5. Say in the pull request what went wrong without the change, so it can be judged without the project's history. Name the project only if the source repo's readers may know of it.
6. Use the `copilot-review` skill if Copilot reviews that repo, and the `merge-permission` skill before merging. The user's word to send the edits back is not permission to merge them.

### 4. Clean up the project

In a pull request on the project:

1. Add this project's facts to its `CLAUDE.md` or `AGENTS.md`.
2. Restore the pinned skill with the command the check prints. If the project needs the general rule before the source pull request merges, add it to `CLAUDE.md` too, with a link to that pull request, and take it out in the update.
3. Run the check again. It must pass.

If a fact had to be added because the shared skill never asked for it, the skill should: add "read this from `CLAUDE.md`" to the change in step 3.

## Roll out a merged version

After the source pull request merges, each project that locks the skill moves to it in a pull request of its own.

1. List the projects: those the user names, or a search for locks that name the source (`gh api -X GET search/code -f q='"OWNER/REPO" filename:skills-lock.json user:OWNER'`). Show the list and get the user's agreement before you open any pull request, unless they already named the projects. Leave out repos they keep as they are, such as finished exercises and archives.
2. In each project, run the check first. If it fails, that project has edits of its own: send those back before updating, or the update erases them.
3. Run `npx skills@<the version the project uses> update <skill>`, read the whole diff, and add any fact the new version reads from `CLAUDE.md`. One update can bring in more than your change.
4. Run the check and the project's own checks, open the pull request, and ask before merging.

## Report

Say in a few lines which skills had edits, where each edit went (source pull request, project file, or dropped and why), which projects are on the new version and which are not, and any question from step 2.
