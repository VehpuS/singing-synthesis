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
//
// JavaScript and TypeScript files are parsed with the project's own `typescript` package when it is installed,
// and read with a heuristic scanner otherwise (set CHECK_SCENARIOS_PARSER=heuristic to force it).
import { existsSync, globSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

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

// Index of the parenthesis that closes the one at `open`, counting only code (see maskSource).
function closingParen(source, open, mask) {
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (mask[i]) continue;
    if (source[i] === '(') depth += 1;
    if (source[i] === ')' && --depth === 0) return i;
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
const BLOCKING = new Set(['skip', 'fails', 'fail', 'failing', 'todo', 'fixme']);
// Modifiers a test or suite declaration can carry. Anything else, such as test.step('x', fn) or
// test.beforeEach('setup', fn), is a helper inside or around tests, not a test.
const DECLARATION_MODIFIERS = new Set([...BLOCKING, 'only', 'concurrent', 'sequential', 'serial', 'parallel', 'shuffle']);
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

// Marks what is not code in a JavaScript or TypeScript file: COMMENT for comments, STRING for strings, template
// literals (with their ${...} parts) and regular expression literals. Text there never reads as a test.
const COMMENT = 1;
const STRING = 2;
// A `/` starts a regular expression, not a division, after these characters or keywords.
const REGEX_AFTER_CHAR = /[(,=:[!&|?{};+\-*%<>~^]/;
const REGEX_AFTER_WORD = /(?:^|[^\w$])(?:return|typeof|case|do|else|in|of|new|delete|void|throw|instanceof|yield|await)$/;
// ...and after the ) that closes one of these conditions: if (x) /re/.test(y)
const CONTROL_BEFORE = /(?:^|[^\w$])(?:if|while|for|with)$/;

function maskSource(source) {
  const mask = new Uint8Array(source.length);
  const length = source.length;

  // From a quote at `start` to just after its closing quote. Plain strings end at a line break.
  const quoted = (start) => {
    let j = start + 1;
    while (j < length && source[j] !== source[start] && source[j] !== '\n') {
      // A backslash escapes the next character; before \r\n it continues the string on the next line.
      j += source[j] === '\\' ? (source.startsWith('\r\n', j + 1) ? 3 : 2) : 1;
    }
    return Math.min(j + 1, length);
  };
  // From a `/` at `start` to just after the regular expression's flags; a `/` inside [...] does not end it.
  // Returns -1 when no closing `/` comes before the line ends, so the `/` was not a regex (as in JSX's </div>).
  const regex = (start) => {
    let j = start + 1;
    let inClass = false;
    while (j < length && source[j] !== '\n') {
      if (source[j] === '\\') j += 1;
      else if (source[j] === '[') inClass = true;
      else if (source[j] === ']') inClass = false;
      else if (source[j] === '/' && !inClass) break;
      j += 1;
    }
    if (source[j] !== '/') return -1;
    j += 1;
    while (j < length && /[a-z]/.test(source[j])) j += 1;
    return j;
  };
  // From a backtick at `start` to just after its closing backtick, through nested ${...} parts.
  const template = (start) => {
    let j = start + 1;
    while (j < length && source[j] !== '`') {
      if (source[j] === '\\') j += 2;
      else if (source[j] === '$' && source[j + 1] === '{') j = code(j + 2, true);
      else j += 1;
    }
    return Math.min(j + 1, length);
  };
  // Scans code from `start`. Inside a template's ${...}, returns just after the closing brace.
  function code(start, interpolation) {
    let depth = 0;
    let previous = -1; // the last code character that is not white space
    const parens = []; // for each open (, whether it follows if, while, for or with
    let controlParen = false; // whether the last ) closed such a condition, after which a / starts a regex
    for (let i = start; i < length; ) {
      const char = source[i];
      let end = -1;
      let kind = STRING;
      if (char === '/' && source[i + 1] === '/') {
        end = source.indexOf('\n', i);
        if (end === -1) end = length;
        kind = COMMENT;
      } else if (char === '/' && source[i + 1] === '*') {
        end = source.indexOf('*/', i + 2);
        end = end === -1 ? length : end + 2;
        kind = COMMENT;
      } else if (char === "'" || char === '"') {
        end = quoted(i);
      } else if (char === '`') {
        end = template(i);
      } else if (
        char === '/' &&
        source[i - 1] !== '<' && // </div> closes a JSX element; a regex never follows < directly
        !(previous > 0 && '+-'.includes(source[previous]) && source[previous - 1] === source[previous]) && // n++ / 2
        (previous === -1 ||
          REGEX_AFTER_CHAR.test(source[previous]) ||
          (source[previous] === ')' && controlParen) ||
          REGEX_AFTER_WORD.test(source.slice(Math.max(0, previous - 11), previous + 1)))
      ) {
        end = regex(i);
      }
      if (end !== -1) {
        mask.fill(kind, i, end);
        if (kind === STRING) previous = end - 1;
        i = end;
        continue;
      }
      if (char === '{') depth += 1;
      if (char === '}') {
        if (interpolation && depth === 0) return i + 1;
        depth -= 1;
      }
      if (char === '(') parens.push(previous !== -1 && CONTROL_BEFORE.test(source.slice(Math.max(0, previous - 5), previous + 1)));
      if (char === ')') controlParen = parens.pop() ?? false;
      if (!/\s/.test(char)) previous = i;
      i += 1;
    }
    return length;
  }

  code(0, false);
  return mask;
}

// node:test and Vitest also take an options object after the title: it('name', { skip: true }, fn).
// A top-level skip, todo or fails key marks the test or suite, unless its whole value is a falsy literal.
const OPTION_KEYS = new Set(['skip', 'todo', 'fails']);
const FALSY = new Set(['false', 'null', 'undefined', '0', "''", '""', '``', 'void 0']);
function optionsBlock(source, afterTitle, mask) {
  // The call's top-level arguments after the title, as [start, end) ranges of code.
  const args = [];
  let depth = 0;
  let start = -1;
  for (let i = afterTitle; i < source.length; i += 1) {
    if (mask[i]) continue;
    const char = source[i];
    if (depth === 0 && char === ',') {
      if (start !== -1) args.push([start, i]);
      start = nextCode(source, mask, i + 1);
      continue;
    }
    if ('([{'.includes(char)) depth += 1;
    else if (')]}'.includes(char) && depth-- === 0) {
      if (start !== -1) args.push([start, i]);
      break;
    }
  }
  const present = args.filter(([from, to]) => source.slice(from, to).trim() !== ''); // drops a trailing comma's empty slot
  const inlineFunction = (from) => /^(?:async\b|function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/.test(source.slice(from, from + 200));
  return present.some(([from, to], index) => {
    // An object literal in any position: it('S', { skip: true }, fn), or Vitest's it('S', fn, { skip: true }).
    if (source[from] === '{' && !mask[from]) return objectBlocks(source, mask, from);
    // it('S', options, fn): options held in a variable cannot be read here, so the test counts as marked
    // (not verified) until the options are written inline.
    const text = source.slice(from, to).trim();
    // it('S', handler, 1000) passes a named callback and a timeout, so only a later inline function makes it options.
    return (
      index === 0 &&
      /^[A-Za-z_$][\w$]*$/.test(text) &&
      !/^(?:async|function)$/.test(text) &&
      present.slice(1).some(([later]) => inlineFunction(later))
    );
  });
}

// Whether the object literal at `open` has a top-level skip, todo or fails key whose value is not a whole
// falsy literal, or a spread that may carry one.
function objectBlocks(source, mask, open) {
  const properties = [];
  let current = '';
  let depth = 0;
  for (let i = open + 1; i < source.length; i += 1) {
    const char = source[i];
    if (mask[i] === COMMENT) {
      current += ' ';
      continue;
    }
    if (!mask[i] && '{[('.includes(char)) depth += 1;
    if (!mask[i] && '}])'.includes(char)) {
      if (depth === 0) break;
      depth -= 1;
    }
    if (!mask[i] && char === ',' && depth === 0) {
      properties.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  properties.push(current);
  return properties.some((property) => {
    if (/^\s*\.\.\./.test(property)) return true; // a spread may carry skip: not verified, so marked
    if (/^\s*\[/.test(property) && !/^\s*\[\s*(['"`])\w+\1\s*\]/.test(property)) return true; // [key]: cannot be read, so marked
    // skip, 'skip', or the computed ['skip']
    const match = /^\s*(?:(['"])(\w+)\1|\[\s*(['"`])(\w+)\3\s*\]|(\w+))\s*(?::([\s\S]*))?$/.exec(property);
    if (!match || !OPTION_KEYS.has(match[2] || match[4] || match[5])) return false;
    if (match[6] === undefined) return true; // shorthand { skip }: a variable that may be true
    return !FALSY.has(match[6].trim());
  });
}

// Playwright's in-body annotations: test.skip(), test.fail(), test.fixme(), with or without a condition, as in
// test.fail(isWebKit, 'known bug'). A conditional one counts too, since it may keep the test from running.
// Inside a test it marks that test; directly inside a describe it marks every test in it.
const ANNOTATION = /\btest\.(?:skip|fail|fixme)\s*\(/g;

// Index of the next code character from `i`, past white space and comments.
const nextCode = (source, mask, i) => {
  while (i < source.length && (mask[i] === COMMENT || /\s/.test(source[i]))) i += 1;
  return i;
};
// A call whose first argument is a whole string is a declaration, test('title', fn), when that string is
// followed by `)` or by `,` and an argument that is not another string. Otherwise the string only starts an
// expression, as in the annotation test.skip('webkit' === browserName, 'later').
function isDeclaration(source, mask, afterTitle) {
  const i = nextCode(source, mask, afterTitle);
  if (source[i] === ')') return true;
  if (source[i] !== ',') return false;
  const j = nextCode(source, mask, i + 1);
  return !(mask[j] === STRING && `'"\``.includes(source[j]));
}

// test.skip, test.fail and test.fixme both declare tests, test.skip(title, fn) or test.skip(title, details, fn),
// and annotate them, test.skip(), test.skip(condition) or test.skip(condition, description). The second argument
// tells them apart: a function or an object literal there means a declaration.
function declaresTest(source, mask, afterOpen) {
  let depth = 0;
  for (let i = afterOpen; i < source.length; i += 1) {
    if (mask[i]) continue;
    const char = source[i];
    if ('([{'.includes(char)) depth += 1;
    else if (')]}'.includes(char) && depth-- === 0) return false; // the call ended with one argument or none
    else if (char === ',' && depth === 0) {
      const second = nextCode(source, mask, i + 1);
      if (source[second] === '{' && !mask[second]) return true;
      return /^(?:async\b|function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/.test(source.slice(second, second + 200));
    }
  }
  return false;
}

// The requirement is the innermost describe around the test; a marked describe marks every test inside it.
function scanJavaScript(source) {
  const suites = [];
  const found = [];
  const mask = maskSource(source);
  let fileBlocked = false;
  CALL.lastIndex = 0;
  for (let match; (match = CALL.exec(source)); ) {
    const { skipped, call, modifiers, title } = match.groups;
    const start = match.index;
    const afterTitle = match.index + match[0].length;
    const helper = modifiers.split('.').some((modifier) => modifier && !DECLARATION_MODIFIERS.has(modifier));
    if (mask[start] || helper || !isDeclaration(source, mask, afterTitle)) {
      // A match that starts in a string, or is not a declaration, may cover a real one: look again from just after it starts.
      CALL.lastIndex = start + 1;
      continue;
    }
    const blocked =
      Boolean(skipped) || modifiers.split('.').some((modifier) => BLOCKING.has(modifier)) || optionsBlock(source, afterTitle, mask);
    const end = closingParen(source, match.indices.groups.open[0], mask);
    (call.endsWith('describe') ? suites : found).push({ title: unescape(title), start, end, blocked });
  }
  for (const match of source.matchAll(ANNOTATION)) {
    if (mask[match.index] || declaresTest(source, mask, match.index + match[0].length)) continue;
    // test.skip('Deferred') or test.skip(/* why */ 'Deferred', fn) declares a test; test.skip('webkit' === name) does not.
    const first = nextCode(source, mask, match.index + match[0].length);
    if (mask[first] === STRING && `'"\``.includes(source[first])) {
      let end = first;
      while (end < source.length && mask[end] === STRING) end += 1;
      if (isDeclaration(source, mask, end)) continue;
    }
    const at = match.index;
    const around = (items) => items.filter((item) => item.start < at && at < item.end);
    const innermost = (items) => items.reduce((inner, item) => (item.start > inner.start ? item : inner));
    const owners = around(found);
    if (owners.length > 0) innermost(owners).blocked = true;
    else if (around(suites).length > 0) innermost(around(suites)).blocked = true;
    else fileBlocked = true; // at the top of the file it marks every test in the file
  }
  for (const test of found) {
    const enclosing = suites.filter((suite) => suite.start < test.start && test.start < suite.end);
    if (enclosing.length === 0) continue;
    const requirement = enclosing.reduce((inner, suite) => (suite.start > inner.start ? suite : inner));
    record(tests, `${requirement.title} > ${test.title}`, !fileBlocked && !test.blocked && !enclosing.some((suite) => suite.blocked));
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

// The project's TypeScript compiler, if it has one: it parses JavaScript, TypeScript and JSX exactly.
function loadTypeScript() {
  if (process.env.CHECK_SCENARIOS_PARSER === 'heuristic') return undefined;
  try {
    return createRequire(resolve('package.json'))('typescript');
  } catch {
    return undefined;
  }
}
const ts = loadTypeScript();

// Reads one JavaScript or TypeScript file with the TypeScript parser. Same rules as scanJavaScript, on the syntax tree.
function scanWithTypeScript(source, file) {
  const kind = /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : /\.ts$|\.mts$|\.cts$/.test(file) ? ts.ScriptKind.TS : ts.ScriptKind.JS;
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  let fileBlocked = false;
  const found = []; // { title, suites, node, blocked }
  // (x), x as T, x satisfies T, <T>x and x! leave the value unchanged at run time.
  const unwrap = (node) => {
    while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isTypeAssertionExpression(node) || ts.isNonNullExpression(node))) node = node.expression;
    return node;
  };
  const isFunction = (node) => (node = unwrap(node)) && (ts.isArrowFunction(node) || ts.isFunctionExpression(node));
  const isTitle = (node) => node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node));
  // describe.skip -> { root: 'describe', modifiers: ['skip'] }; test.describe.only -> { root: 'test', modifiers: ['describe', 'only'] }
  const callee = (expression) => {
    const modifiers = [];
    while (ts.isPropertyAccessExpression(expression)) {
      modifiers.unshift(expression.name.text);
      expression = expression.expression;
    }
    return ts.isIdentifier(expression) ? { root: expression.text, modifiers } : undefined;
  };
  const falsy = (node) =>
    node.kind === ts.SyntaxKind.FalseKeyword ||
    node.kind === ts.SyntaxKind.NullKeyword ||
    (ts.isIdentifier(node) && node.text === 'undefined') ||
    (ts.isNumericLiteral(node) && Number(node.text) === 0) ||
    (isTitle(node) && node.text === '') ||
    (ts.isVoidExpression(node) && ts.isNumericLiteral(node.expression));
  const objectBlocks = (object) =>
    object.properties.some((property) => {
      if (ts.isSpreadAssignment(property)) return true; // may carry skip: not verified, so marked
      if (ts.isShorthandPropertyAssignment(property)) return OPTION_KEYS.has(property.name.text);
      if (!ts.isPropertyAssignment(property)) return false;
      const name = property.name;
      let key;
      if (ts.isIdentifier(name) || ts.isStringLiteral(name)) key = name.text;
      else if (ts.isComputedPropertyName(name)) {
        if (!isTitle(name.expression)) return true; // [key]: cannot be read, so marked
        key = name.expression.text;
      }
      return OPTION_KEYS.has(key) && !falsy(property.initializer);
    });
  // Options after the title: an object literal anywhere, or a name or property followed later by an inline function.
  const optionsBlock = (rest) =>
    rest.some((arg, index) => {
      arg = unwrap(arg);
      if (ts.isObjectLiteralExpression(arg)) return objectBlocks(arg);
      return (ts.isIdentifier(arg) || ts.isPropertyAccessExpression(arg)) && rest.slice(index + 1).some(isFunction);
    });

  // A named helper: function skipOnWebKit() {...} or const skipOnWebKit = () => {...}. Returns its name and body.
  const helperOf = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name && node.body) return { name: node.name.text, body: node.body };
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && isFunction(node.initializer))
      return { name: node.name.text, body: unwrap(node.initializer).body };
    return undefined;
  };
  // A test.skip/fail/fixme call that isn't a declaration with a title or a body, as when it runs outside a test.
  const looksLikeAnnotation = (call) => {
    const name = callee(call.expression);
    if (!name || name.root !== 'test' || name.modifiers.length !== 1 || !['skip', 'fail', 'fixme'].includes(name.modifiers[0])) return false;
    const [first, ...rest] = call.arguments;
    const titled = isTitle(first) && !(rest[0] && isTitle(rest[0]));
    return !titled && !rest.some((arg) => isFunction(arg) || ts.isObjectLiteralExpression(unwrap(arg)));
  };
  const declares = (node) => {
    if (!ts.isCallExpression(node)) return false;
    const name = callee(node.expression);
    return !!name && /^x?(describe|it|test)$/.test(name.root) && isTitle(node.arguments[0]);
  };
  // Helpers that annotate when called, directly or through another such helper. Their bodies' own annotations
  // count only where the helper is called, so one that is never called marks nothing.
  const helpers = new Map();
  (function collect(node) {
    const helper = helperOf(node);
    if (helper) helpers.set(helper.name, helper.body);
    ts.forEachChild(node, collect);
  })(tree);
  const annotating = new Set();
  for (let changed = true; changed; ) {
    changed = false;
    for (const [name, body] of helpers) {
      if (annotating.has(name)) continue;
      let found = false;
      (function scan(node) {
        if (found || (node !== body && helperOf(node))) return;
        if (ts.isCallExpression(node) && (looksLikeAnnotation(node) || (ts.isIdentifier(node.expression) && annotating.has(node.expression.text))))
          found = true;
        else if (!declares(node)) ts.forEachChild(node, scan); // a suite or test declared in the helper keeps its own annotations
      })(body);
      if (found) {
        annotating.add(name);
        changed = true;
      }
    }
  }
  const mark = (suites, test) => {
    if (test) test.blocked = true;
    else if (suites.length > 0) suites[suites.length - 1].blocked = true;
    else fileBlocked = true;
  };

  function visit(node, suites, test, inHelper) {
    const helper = helperOf(node);
    if (helper) {
      ts.forEachChild(node, (child) => visit(child, suites, test, true));
      return;
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && annotating.has(node.expression.text)) mark(suites, test);
    if (ts.isCallExpression(node)) {
      const name = callee(node.expression);
      const [first, ...rest] = node.arguments;
      if (name) {
        let { root, modifiers } = name;
        const x = /^x(?:describe|it|test)$/.test(root);
        if (x) root = root.slice(1);
        const isSuite = root === 'describe' || (root === 'test' && modifiers[0] === 'describe');
        const own = isSuite && root === 'test' ? modifiers.slice(1) : modifiers;
        const annotationName = root === 'test' && own.length === 1 && ['skip', 'fail', 'fixme'].includes(own[0]);
        const knownRoot = ['describe', 'it', 'test'].includes(root);
        const declarationShape =
          knownRoot && own.every((modifier) => DECLARATION_MODIFIERS.has(modifier)) && isTitle(first) && !(rest[0] && isTitle(rest[0]));
        // test.skip(...) inside a test is always an annotation. Elsewhere test.skip('title', body) declares a test whatever body is,
        // and test.skip(title, () => {}) with a computed title is a declaration this check cannot match.
        const hasBody = rest.some((arg) => isFunction(arg) || ts.isObjectLiteralExpression(unwrap(arg)));
        const isAnnotation = annotationName && !isSuite && (test ? true : !declarationShape && !hasBody);
        if (isAnnotation) {
          if (!inHelper) mark(suites, test);
        } else if (declarationShape) {
          const blocked = x || own.some((modifier) => BLOCKING.has(modifier)) || optionsBlock(rest);
          const entry = { title: first.text, blocked };
          if (isSuite) {
            for (const arg of rest) visit(arg, [...suites, entry], test, false);
            return;
          }
          entry.suites = suites;
          if (suites.length > 0) found.push(entry);
          for (const arg of rest) visit(arg, suites, entry, false);
          return;
        }
      }
    }
    ts.forEachChild(node, (child) => visit(child, suites, test, inHelper));
  }
  visit(tree, [], undefined, false);
  for (const test of found) {
    const requirement = test.suites[test.suites.length - 1];
    record(tests, `${requirement.title} > ${test.title}`, !fileBlocked && !test.blocked && !test.suites.some((suite) => suite.blocked));
  }
}

// A harness of its own (no describe/it names) names what a step checks in a comment on its own line:
// `// scenario: <Requirement> > <Scenario>` (or `# scenario: ...` in Python). It counts as a running test.
const HARNESS_MARKER = /^[ \t]*(?:\/\/|#|\/?\*+)[ \t]*scenario:[ \t]*(?<requirement>\S.*?)[ \t]+>[ \t]+(?<scenario>\S.*?)[ \t]*(?:\*\/)?[ \t]*$/gm;
for (const file of new Set(TEST_FILES.flatMap((pattern) => globSync(pattern, { exclude: IGNORED })))) {
  const source = readFileSync(file, 'utf8');
  if (file.endsWith('.py')) scanPython(source);
  else if (ts) scanWithTypeScript(source, file);
  else scanJavaScript(source);
  for (const { groups } of source.matchAll(HARNESS_MARKER)) record(tests, `${groups.requirement} > ${groups.scenario}`, true);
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
