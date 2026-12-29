#!/usr/bin/env node
// Turns a Vitest or Playwright JSON report into a short markdown summary for a CI job, shown on the run's Summary
// page: how much passed, failed or was skipped, by folder (unit tests) or by browser and screen (browser tests), with
// every test file listed underneath. Openspec: e2e-browser-tests, task 4.6. Report only: it never fails, whatever the
// file holds, so the test step alone decides whether the job passes.
//
//   node scripts/ci/test-summary.mjs vitest "Unit tests" test-results/unit.json >> "$GITHUB_STEP_SUMMARY"
//   node scripts/ci/test-summary.mjs playwright "Browser tests" test-results/e2e-fast.json >> "$GITHUB_STEP_SUMMARY"

import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { pathToFileURL } from "node:url";

/** Failures and skip reasons listed in full; more are only counted, since GitHub cuts a summary off at 1 MiB. */
const MAX_LISTED = 50;
const MAX_ERROR_LENGTH = 300;
const ESCAPE_CODES = /\u001b\[[0-9;]*m/g;

/** Text from a report, safe in a markdown table or list: one line, no HTML, no colour codes, no `|`. */
const clean = (text) =>
    String(text ?? "")
        .replace(ESCAPE_CODES, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/([|*_`[\]])/g, "\\$1")
        .replace(/\s+/g, " ")
        .trim();

/** The first line of an error message, cut to a readable length. */
const firstLine = (message) => {
    const line =
        String(message ?? "")
            .replace(ESCAPE_CODES, "")
            .split("\n")
            .find((text) => text.trim()) ?? "";
    return clean(line.length > MAX_ERROR_LENGTH ? `${line.slice(0, MAX_ERROR_LENGTH)}…` : line);
};

const count = (n) => n.toLocaleString("en-US");
const plural = (n, noun) => `${count(n)} ${noun}${n === 1 ? "" : "s"}`;

const duration = (ms) => {
    if (!Number.isFinite(ms) || ms < 0) return "";
    const seconds = Math.round(ms / 1000);
    return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
};

const OUTCOMES = ["passed", "failed", "flaky", "skipped"];

/** How many of these tests had each outcome. */
const tally = (tests) =>
    Object.fromEntries(OUTCOMES.map((outcome) => [outcome, tests.filter((test) => test.outcome === outcome).length]));

const groupBy = (items, key) => {
    const groups = new Map();
    for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
    return new Map([...groups].sort(([a], [b]) => a.localeCompare(b)));
};

/** "src/oddVoiceJSON" for every test file below it, however deep. */
const folderOf = (file) => {
    const parts = file.split("/").slice(0, -1);
    return parts.slice(0, 2).join("/") || ".";
};

const VITEST_OUTCOMES = { passed: "passed", failed: "failed" };

/** The tests in a Vitest `json` report. `root` is the folder that file names are shown from. */
const readVitest = (report, root) => {
    const files = report.testResults ?? [];
    const tests = files.flatMap((file) =>
        (file.assertionResults ?? []).map((test) => ({
            file: relative(root, file.name),
            name: [...(test.ancestorTitles ?? []), test.title].filter(Boolean).join(" › "),
            outcome: VITEST_OUTCOMES[test.status] ?? "skipped",
            error: test.failureMessages?.[0],
        }))
    );
    // A file that can't even be loaded has no failed test to show, only its own message.
    const errors = files
        .filter((file) => file.status === "failed" && !file.assertionResults?.some((test) => test.status === "failed"))
        .map((file) => `${relative(root, file.name)}: ${file.message || "failed outside a test"}`);
    const ends = files.map((file) => file.endTime).filter(Number.isFinite);
    return { tests, errors, durationMs: Math.max(...ends) - report.startTime };
};

const PLAYWRIGHT_OUTCOMES = { expected: "passed", unexpected: "failed", flaky: "flaky", skipped: "skipped" };

/** The tests in a Playwright `json` report: one for each scenario in each project (browser and screen). */
const readPlaywright = (report) => {
    const walk = (suite, titles) => [
        ...(suite.specs ?? []).flatMap((spec) =>
            (spec.tests ?? []).map((test) => ({
                file: spec.file ?? suite.file,
                name: [...titles, spec.title].filter(Boolean).join(" › "),
                project: test.projectName,
                outcome: PLAYWRIGHT_OUTCOMES[test.status] ?? "skipped",
                // test.fail(): the scenario is known to fail, and counts as passed while it does.
                knownFailure: test.status === "expected" && test.expectedStatus === "failed",
                error: test.results?.find((result) => result.error)?.error.message,
                reason: test.annotations?.find((note) => note.type === "skip" || note.type === "fixme")?.description,
            }))
        ),
        ...(suite.suites ?? []).flatMap((child) => walk(child, [...titles, child.title])),
    ];
    return {
        // A top-level suite is a file, whose title is its name.
        tests: (report.suites ?? []).flatMap((file) => walk(file, [])),
        errors: (report.errors ?? []).map((error) => error.message),
        durationMs: report.stats?.duration,
    };
};

const READERS = { vitest: readVitest, playwright: readPlaywright };

const table = (header, rows) => [
    `| ${header.join(" | ")} |`,
    `|${header.map((_, i) => (i ? "--:" : "---")).join("|")}|`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
    "",
];

const details = (summary, lines) => [`<details><summary>${summary}</summary>`, "", ...lines, "", "</details>", ""];

const listed = (items) => [
    ...items.slice(0, MAX_LISTED).map((item) => `- ${item}`),
    ...(items.length > MAX_LISTED ? [`- … and ${count(items.length - MAX_LISTED)} more, in the job's log`] : []),
    "",
];

const describeTest = (test) =>
    `**${clean(test.name)}**, ${clean(test.file)}${test.project ? ` (${clean(test.project)})` : ""}` +
    (test.error ? `: ${firstLine(test.error)}` : "");

/** Outcome columns worth showing: always passed and failed, the others only when a test had them. */
const shownOutcomes = (totals) => OUTCOMES.filter((o) => o === "passed" || o === "failed" || totals[o]);

const heading = (outcome) => outcome[0].toUpperCase() + outcome.slice(1);

/** One row for each group: its name, then how many tests had each outcome. */
const outcomeTable = (label, groups, totals, extra) => {
    const outcomes = shownOutcomes(totals);
    return table(
        [label, ...(extra ? [extra.label] : []), ...outcomes.map(heading)],
        [...groups].map(([name, tests]) => {
            const counts = tally(tests);
            return [clean(name), ...(extra ? [extra.value(tests)] : []), ...outcomes.map((o) => count(counts[o]))];
        })
    );
};

/** What one file's tests did in one browser and screen, in a table cell. */
const cell = (tests) => {
    if (!tests.length) return "–";
    const counts = tally(tests);
    if (counts.failed) return `❌ ${counts.failed} of ${tests.length} failed`;
    const notes = [counts.flaky && `${counts.flaky} flaky`, counts.skipped && `${counts.skipped} skipped`].filter(Boolean);
    const passed = counts.passed ? `✅ ${counts.passed}` : "";
    return [passed, notes.join(", ")].filter(Boolean).join(", ");
};

/** The markdown summary of a `vitest` or `playwright` report, or of a missing one. */
export function testSummary(kind, title, report, root = process.cwd()) {
    if (!report || typeof report !== "object") {
        return `## ⚠️ ${title}: no results\n\nThe tests didn't start, or stopped before writing their report. See the job's log.\n\n`;
    }
    const { tests, errors, durationMs } = READERS[kind](report, root);
    const totals = tally(tests);
    const ok = totals.failed === 0 && errors.length === 0 && tests.length > 0 && report.success !== false;
    const files = groupBy(tests, (test) => test.file);
    const projects = groupBy(
        tests.filter((test) => test.project),
        (test) => test.project
    );
    const counted = OUTCOMES.filter((o) => o === "passed" || totals[o]).map((o) => `${count(totals[o])} ${o}`);
    const where = [
        plural(files.size, "test file"),
        ...(projects.size ? [plural(projects.size, "browser and screen combination")] : []),
        ...(duration(durationMs) ? [duration(durationMs)] : []),
    ];
    const lines = [`## ${ok ? "✅" : "❌"} ${title}: ${counted.join(", ")}`, "", `${where.join(" · ")}`, ""];

    if (errors.length) lines.push("### Errors outside a test", "", ...listed(errors.map(firstLine)));
    for (const [outcome, label] of [
        ["failed", "Failed"],
        ["flaky", "Flaky (failed, then passed on a retry)"],
    ]) {
        const matching = tests.filter((test) => test.outcome === outcome);
        if (matching.length) lines.push(`### ${label}`, "", ...listed(matching.map(describeTest)));
    }

    if (projects.size) {
        lines.push(...outcomeTable("Browser and screen", projects, totals));
        const names = [...projects.keys()];
        const rows = [...files].map(([file, inFile]) => [
            clean(file),
            ...names.map((name) => cell(inFile.filter((test) => test.project === name))),
        ]);
        lines.push(...details("Every test file, by browser and screen", table(["Test file", ...names.map(clean)], rows)));
    } else {
        const fileCount = { label: "Files", value: (inFolder) => count(new Set(inFolder.map((test) => test.file)).size) };
        lines.push(...outcomeTable("Folder", groupBy(tests, (test) => folderOf(test.file)), totals, fileCount));
        lines.push(...details("Every test file", outcomeTable("Test file", files, totals)));
    }

    const known = groupBy(
        tests.filter((test) => test.knownFailure),
        (test) => `${clean(test.name)}, ${clean(test.file)}`
    );
    if (known.size) {
        lines.push(
            ...details(
                `Known failures counted as passed (${[...known.values()].flat().length})`,
                listed([...known].map(([name, all]) => `${name}: ${all.map((test) => clean(test.project)).join(", ")}`))
            )
        );
    }
    const reasons = groupBy(
        tests.filter((test) => test.outcome === "skipped"),
        (test) => clean(test.reason) || "No reason given"
    );
    if (reasons.size) {
        const items = [...reasons].map(([reason, all]) => `${reason}: ${count(all.length)}`);
        lines.push(...details(`Why ${plural(totals.skipped, "test")} ${totals.skipped === 1 ? "was" : "were"} skipped`, listed(items)));
    }
    return `${lines.join("\n")}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [kind = "vitest", title = "Tests", file] = process.argv.slice(2);
    let summary;
    try {
        summary = testSummary(kind, title, JSON.parse(readFileSync(file, "utf8")));
    } catch {
        summary = testSummary(kind, title, undefined);
    }
    process.stdout.write(summary);
}
