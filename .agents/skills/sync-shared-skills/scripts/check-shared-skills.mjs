// Fails when an installed shared skill no longer matches the version pinned in skills-lock.json.
// Run from the project root (Node 22+):
//
//   node check-shared-skills.mjs
//
// Exit codes: 0 every locked skill matches, 1 a skill was edited or is missing, 2 the check could not run.
//
// The skills CLI (npm `skills`) compares each skill's files with the hash in the lock, so nothing is downloaded
// from the skills' source repos: a private source needs no token here. Skills that are not in the lock (the
// project's own, or generated ones) are ignored. Set SKILLS_CLI to use another version of the CLI.
import { spawnSync } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

const CLI = process.env.SKILLS_CLI || 'skills@1.12.2';
const LOCK = 'skills-lock.json';
// Left out of the lock's hash by the skills CLI.
const NOT_HASHED = new Set(['metadata.json', '.git', '__pycache__', '__pypackages__']);

function stop(message) {
  console.error(`Could not check the shared skills: ${message}`);
  process.exit(2);
}

// The CLI only warns about a lock it cannot read and then calls every skill untracked, so read it here first.
let locked;
try {
  locked = Object.keys(JSON.parse(readFileSync(LOCK, 'utf8')).skills);
} catch (error) {
  stop(error.code === 'ENOENT' ? `no ${LOCK} in ${process.cwd()}.` : `${LOCK} is not a valid lock (${error.message}).`);
}
if (locked.length === 0) stop(`${LOCK} locks no skills.`);

const run = spawnSync('npx', ['-y', CLI, 'list', '--json'], {
  encoding: 'utf8',
  env: { ...process.env, DISABLE_TELEMETRY: '1' },
  shell: process.platform === 'win32', // npx is a .cmd file there
});
let rows;
try {
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error(`exit code ${run.status}`);
  rows = JSON.parse(run.stdout).filter((row) => row.status !== 'untracked');
} catch (error) {
  stop(`\`npx ${CLI} list --json\` failed: ${error.message}\n${run.stderr ?? ''}`);
}
if (rows.length < locked.length) stop(`${CLI} read ${rows.length} of the ${locked.length} skills in ${LOCK}.\n${run.stderr}`);

// Every file under a folder as "path -> content", with CRLF read as LF like the lock's hash.
function contents(dir, prefix = '', files = new Map()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (NOT_HASHED.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) contents(path, `${prefix}${entry.name}/`, files);
    else if (statSync(path, { throwIfNoEntry: false })?.isFile()) files.set(prefix + entry.name, readFileSync(path, 'latin1').replaceAll('\r\n', '\n'));
  }
  return files;
}

function sameContents(a, b) {
  const [left, right] = [contents(a), contents(b)];
  return left.size === right.size && [...left].every(([name, content]) => right.get(name) === content);
}

// The CLI checks one copy of each skill. An agent folder normally links to that copy, but a real folder in the
// link's place (such as .claude/skills/<name> beside .agents/skills/<name>) can differ from it unseen.
function otherCopies(path) {
  return readdirSync('.', { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith('.'))
    .map((entry) => join(entry.name, 'skills', basename(path)))
    .filter((copy) => lstatSync(copy, { throwIfNoEntry: false })?.isDirectory() && realpathSync(copy) !== realpathSync(path));
}

const problems = [];
for (const { name, path, source, status } of rows) {
  if (status === 'missing') {
    problems.push(`${name} (from ${source}): missing, or its SKILL.md is gone or has another name`);
    continue;
  }
  if (status !== 'tracked') problems.push(`${name} (from ${source}): edited in ${relative('.', path)}`);
  for (const copy of otherCopies(path)) {
    if (!sameContents(path, copy)) problems.push(`${name} (from ${source}): ${copy} differs from ${relative('.', path)}`);
  }
}

if (problems.length) {
  console.error(`Shared skills that do not match ${LOCK}:\n`);
  console.error(problems.map((problem) => `  ${problem}`).join('\n'));
  console.error(`
Shared skills are changed in the repo they come from. An edit made here reaches no other project, and the next
\`skills update\` or \`skills install\` overwrites it without asking.

- To keep an edit, use the \`sync-shared-skills\` skill: it sends what every project can use to the source repo
  and moves what is about this project into its CLAUDE.md or AGENTS.md.
- To drop every edit, delete any copy listed as differing, then restore the pinned versions:
  npx ${CLI} install --frozen-lockfile`);
  process.exit(1);
}
console.log(`${locked.length} shared skills match ${LOCK}.`);
