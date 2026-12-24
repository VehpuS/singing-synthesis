// Compares the scenarios in an OpenSpec change with the acceptance tests. Run from the project root (Node 22+).
//
//   node check-scenarios.mjs <change>                    fails if a scenario has no test
//   node check-scenarios.mjs <change> --final            also fails if a test, or the describe around it, is marked as failing or skipped
//   node check-scenarios.mjs <change> --tests "<glob>,<glob>"   only look for tests in these files
//
// A scenario is matched by name:
// - JavaScript and TypeScript: describe('<requirement>') containing it('<scenario>') or test('<scenario>')
// - Python (pytest): class Test<Requirement> containing def test_<scenario>, compared as lowercase words,
//   so "Reject invalid due dates" > "Impossible date" matches TestRejectInvalidDueDates.test_impossible_date
import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const isFinal = args.includes('--final');
const testsIndex = args.indexOf('--tests');
const testsArg = testsIndex === -1 ? undefined : args[testsIndex + 1];
const change = args.find((arg, index) => !arg.startsWith('--') && (testsIndex === -1 || index !== testsIndex + 1));
const specsDir = join('openspec/changes', change ?? '', 'specs');

if (!change || !existsSync(specsDir)) {
  console.error(change ? `No specs found in ${specsDir}` : 'Usage: check-scenarios.mjs <change> [--final] [--tests "<glob>,<glob>"]');
  process.exit(2);
}

// Splits "a,b" into globs, keeping commas inside {...} and [...] (as in "src/**/*.{test,spec}.ts").
function splitGlobs(value) {
  const globs = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];
    if (char === '\\') {
      current += char + (value[i + 1] ?? '');
      i += 1;
      continue;
    }
    if (char === '{' || char === '[') depth += 1;
    if ((char === '}' || char === ']') && depth > 0) depth -= 1;
    if (char === ',' && depth === 0) {
      globs.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  globs.push(current.trim());
  return globs.filter(Boolean);
}

// Index of the parenthesis that closes the one at `open`, skipping strings, template literals and comments.
function closingParen(source, open) {
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    const char = source[i];
    if (char === '/' && source[i + 1] === '/') {
      i = source.indexOf('\n', i);
      if (i === -1) return source.length;
    } else if (char === '/' && source[i + 1] === '*') {
      i = source.indexOf('*/', i + 2) + 1;
      if (i === 0) return source.length;
    } else if (char === "'" || char === '"' || char === '`') {
      for (i += 1; i < source.length && source[i] !== char; i += 1) if (source[i] === '\\') i += 1;
    } else if (char === '(') {
      depth += 1;
    } else if (char === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return source.length;
}

const TEST_FILES = testsArg
  ? splitGlobs(testsArg)
  : ['**/*.{test,spec}.{ts,tsx,js,jsx,mjs,cjs}', '**/test_*.py', '**/*_test.py'];
const IGNORED = ['**/node_modules/**', '**/dist/**', '**/build/**', '**/.git/**', '**/.venv/**', '**/venv/**', '**/__pycache__/**'];
const TITLE = String.raw`(?<open>\()\s*(?<quote>['"\`])(?<title>(?:\\.|(?!\k<quote>).)*)\k<quote>`;
const CALL = new RegExp(String.raw`\b(?<skipped>x)?(?<call>(?:test\.)?describe|it|test)(?<modifiers>(?:\.\w+)*)${TITLE}`, 'gd');
// Modifiers that keep a test or suite from running normally. Others, such as only, concurrent or serial, do not.
const BLOCKING = new Set(['skip', 'fails', 'fail', 'todo', 'fixme']);
const unescape = (title) => title.replace(/\\(.)/g, '$1');

// "requirement > scenario" -> true if any test for it runs normally, false if all are marked.
// JavaScript keys are the exact titles; Python keys are the words of the names (see words()).
const tests = new Map();
const pythonTests = new Map();
const record = (map, key, runs) => map.set(key, map.get(key) || runs);

// "Reject invalid due dates", "TestRejectInvalidDueDates" and "reject_invalid_due_dates" -> "reject invalid due dates"
const words = (name) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(' ');

// The requirement is the innermost describe around the test; a marked describe marks every test inside it.
function scanJavaScript(source) {
  const suites = [];
  for (const match of source.matchAll(CALL)) {
    const { skipped, call, modifiers, title } = match.groups;
    const start = match.index;
    const blocked = Boolean(skipped) || modifiers.split('.').some((modifier) => BLOCKING.has(modifier));
    const enclosing = suites.filter((suite) => suite.start < start && start < suite.end);
    if (call.endsWith('describe')) {
      suites.push({ title: unescape(title), start, end: closingParen(source, match.indices.groups.open[0]), blocked });
      continue;
    }
    if (enclosing.length === 0) continue;
    const requirement = enclosing.reduce((inner, suite) => (suite.start > inner.start ? suite : inner));
    record(tests, `${requirement.title} > ${unescape(title)}`, !blocked && !enclosing.some((suite) => suite.blocked));
  }
}

// pytest markers that keep a test or class from running normally.
const PYTHON_BLOCKING = /\bmark\.(?:skip|skipif|xfail)\b/;

// Joins physical lines into logical ones while brackets or a triple-quoted string are open, so multiline
// decorators and `pytestmark = [...]` lists are read whole. Comments and the contents of strings are dropped,
// so text inside a docstring never looks like code or opens a bracket.
function logicalLines(source) {
  const lines = [];
  let current = null;
  let depth = 0;
  let quote = null; // the open string's delimiter: one or three single or double quotes
  for (const raw of source.split('\n')) {
    let line = '';
    for (let i = 0; i < raw.length; i += 1) {
      const char = raw[i];
      if (quote) {
        if (char === '\\') {
          i += 1;
        } else if (raw.startsWith(quote, i)) {
          line += quote;
          i += quote.length - 1;
          quote = null;
        }
        continue;
      }
      if (char === '#') break;
      if (char === '"' || char === "'") {
        quote = raw.startsWith(char.repeat(3), i) ? char.repeat(3) : char;
        line += quote;
        i += quote.length - 1;
      } else {
        if ('([{'.includes(char)) depth += 1;
        else if (')]}'.includes(char)) depth = Math.max(0, depth - 1);
        line += char;
      }
    }
    // A single-quoted string cannot span lines; close it so one stray quote does not swallow the file.
    if (quote && quote.length === 1) quote = null;
    if (current === null) {
      if (line.trim() === '') continue;
      current = { indent: line.match(/^\s*/)[0].length, text: line.trim() };
    } else {
      current.text += ` ${line.trim()}`;
    }
    if (depth === 0 && quote === null) {
      lines.push(current);
      current = null;
    }
  }
  if (current) lines.push(current);
  return lines;
}

// A test is a def test_* directly in the body of the innermost Test* class. Functions nested in other
// functions are not collected by pytest, so they are ignored. A class's markers, from decorators or a
// pytestmark assignment anywhere in its body, mark every test in it, and a module-level pytestmark marks the
// whole file, so results are worked out at the end.
function scanPython(source) {
  const scopes = []; // { kind: 'class' | 'def', name, indent, blocked }
  const found = []; // { classes, requirement, scenario, blocked }
  let decorators = [];
  let moduleBlocked = false; // a module-level pytestmark marks every test in the file
  for (const { indent, text } of logicalLines(source)) {
    if (text.startsWith('@')) {
      decorators.push(text);
      continue;
    }
    while (scopes.length && indent <= scopes.at(-1).indent) scopes.pop();
    const blocked = decorators.some((decorator) => PYTHON_BLOCKING.test(decorator));
    decorators = [];
    const parent = scopes.at(-1);
    if (/^pytestmark\s*=/.test(text) && (parent === undefined || parent.kind === 'class')) {
      if (PYTHON_BLOCKING.test(text)) {
        if (parent) parent.blocked = true;
        else moduleBlocked = true;
      }
      continue;
    }
    const classMatch = text.match(/^class\s+(\w+)\s*[(:]/);
    if (classMatch) {
      const name = /^Test/.test(classMatch[1]) ? classMatch[1].replace(/^Test_?/, '') : null;
      scopes.push({ kind: 'class', name, indent, blocked });
      continue;
    }
    const defMatch = text.match(/^(?:async\s+)?def\s+(\w+)\s*\(/);
    if (!defMatch) continue;
    scopes.push({ kind: 'def', name: defMatch[1], indent, blocked });
    const testMatch = defMatch[1].match(/^test_?(\w+)$/);
    if (!testMatch || parent?.kind !== 'class' || parent.name === null) continue;
    const classes = scopes.filter((scope) => scope.kind === 'class');
    found.push({ classes, requirement: parent.name, scenario: testMatch[1], blocked });
  }
  for (const { classes, requirement, scenario, blocked } of found) {
    const runs = !moduleBlocked && !blocked && !classes.some((scope) => scope.blocked);
    record(pythonTests, `${words(requirement)} > ${words(scenario)}`, runs);
  }
}

for (const file of new Set(TEST_FILES.flatMap((pattern) => globSync(pattern, { exclude: IGNORED })))) {
  const source = readFileSync(file, 'utf8');
  if (file.endsWith('.py')) scanPython(source);
  else scanJavaScript(source);
}

// true if any matching test runs, false if all matching tests are marked, undefined if none matches.
function lookup(requirement, scenario) {
  const results = [tests.get(`${requirement} > ${scenario}`), pythonTests.get(`${words(requirement)} > ${words(scenario)}`)];
  if (results.includes(true)) return true;
  return results.includes(false) ? false : undefined;
}

const missing = [];
const pending = [];
let count = 0;
for (const file of globSync(join(specsDir, '**/spec.md'))) {
  let section = '';
  let requirement = '';
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    section = line.match(/^## (.+)/)?.[1].trim() ?? section;
    requirement = line.match(/^### Requirement:\s*(.+)/)?.[1].trim() ?? requirement;
    const scenario = line.match(/^#### Scenario:\s*(.+)/)?.[1].trim();
    if (!scenario || section.startsWith('REMOVED')) continue;
    count += 1;
    const key = `${requirement} > ${scenario}`;
    const runs = lookup(requirement, scenario);
    if (runs === undefined) missing.push(key);
    else if (!runs) pending.push(key);
  }
}

const print = (heading, keys) => keys.length && console.log(`${heading}\n${keys.map((key) => `  ${key}`).join('\n')}`);
print('No acceptance test:', missing);
print('Still marked as failing or skipped:', pending);
console.log(`${count - missing.length - pending.length} of ${count} scenarios covered, ${pending.length} pending.`);
process.exit(missing.length || (isFinal && pending.length) ? 1 : 0);
