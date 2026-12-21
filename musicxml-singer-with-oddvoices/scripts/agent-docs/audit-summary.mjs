#!/usr/bin/env node
// Turns an `ax audit --json` or `ax webmcp-audit --json` result (ora's agent-readiness score) into a short markdown
// report for a CI job's summary (openspec/changes/agent-access, follow-up A.14 and the user's ask of Dec 21 to track
// the audit in CI). Report only: it never fails, whatever the file holds.
//
//   node scripts/agent-docs/audit-summary.mjs "<title>" <result.json> >> "$GITHUB_STEP_SUMMARY"

import { readFileSync } from "node:fs";

/** Text from ora's payload, safe in a markdown summary: no HTML, and no `|` to break a table. */
const clean = (text) =>
    String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\|/g, "\\|")
        .replace(/\s+/g, " ")
        .trim();

/** The markdown report for one audit result, or for a missing or failed one. */
export function auditSummary(title, result) {
    if (!result || typeof result !== "object")
        return `## ${title}\n\nNo result: the audit didn't run or wrote nothing.\n`;
    if (result.error) {
        return `## ${title}\n\nora could not score it: ${clean(result.error.code)}: ${clean(result.error.message)}\n`;
    }
    const lines = [
        `## ${title}: ${result.score ?? "?"}/${result.scoreMax ?? 100} (${clean(result.grade ?? "no grade")})`,
        "",
    ];
    if (result.url)
        lines.push(
            `Full report: ${clean(result.url)}${result.scannedAt ? `, scanned ${clean(result.scannedAt)}` : ""}`,
            ""
        );
    const layers = Array.isArray(result.layers) ? result.layers : [];
    if (layers.length) {
        lines.push("| Layer | Score |", "|---|---|");
        for (const layer of layers) lines.push(`| ${clean(layer.name)} | ${layer.score}/${layer.maxScore} |`);
        lines.push("");
        const failing = layers.flatMap((layer) =>
            (layer.checks ?? []).filter((check) => ["fail", "warning", "error"].includes(check.status))
        );
        if (failing.length) {
            lines.push("<details><summary>Checks that failed or warned</summary>", "");
            for (const check of failing)
                lines.push(`- ${clean(check.status)}: ${clean(check.name)} (${clean(check.id)})`);
            lines.push("", "</details>", "");
        }
    }
    if (!layers.length) {
        // Not the domain audit's shape (the WebMCP audit's, for one): show what ora sent, so nothing is hidden.
        const shown = JSON.stringify(result, null, 2);
        lines.push(
            "<details><summary>ora's result</summary>",
            "",
            "```json",
            shown.length > 6000 ? `${shown.slice(0, 6000)}\n…` : shown,
            "```",
            "",
            "</details>",
            ""
        );
    }
    const fixes = Array.isArray(result.topFixes) ? result.topFixes.slice(0, 5) : [];
    if (fixes.length) {
        lines.push("Top fixes, as ora ranks them:", "");
        fixes.forEach((fix, i) =>
            lines.push(`${i + 1}. ${clean(fix.name)} (about +${fix.estScoreGain ?? "?"}): ${clean(fix.recommendation)}`)
        );
        lines.push("");
    }
    return `${lines.join("\n")}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const [title = "ora audit", file] = process.argv.slice(2);
    let result;
    try {
        result = JSON.parse(readFileSync(file, "utf8"));
    } catch {
        result = undefined;
    }
    process.stdout.write(auditSummary(title, result));
}
