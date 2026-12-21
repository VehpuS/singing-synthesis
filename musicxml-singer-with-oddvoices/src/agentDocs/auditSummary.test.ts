import { describe, expect, it } from "vitest";

// @ts-expect-error: a plain ES module with no types; the CI jobs run it as is.
import { auditSummary } from "../../scripts/agent-docs/audit-summary.mjs";

// The report the CI jobs write from ora's audits (openspec/changes/agent-access, follow-up A.14 and the user's ask of
// Dec 21 to track the audit in CI): report only, so it must turn any payload, or none, into a readable summary.

const AUDIT = {
    score: 14,
    scoreMax: 100,
    grade: "F",
    url: "https://ora.ai/vehpus.github.io",
    scannedAt: "2026-12-21T13:27:07.134Z",
    layers: [
        {
            name: "Discovery",
            score: 4,
            maxScore: 12,
            checks: [
                { id: "ard-catalog", name: "ARD discovery", status: "pass", score: 1, maxScore: 1 },
                { id: "llms-txt-exists", name: "llms.txt | root", status: "fail", score: 0, maxScore: 1 },
                { id: "mcp-registry-listed", name: "MCP registry", status: "na", score: 0, maxScore: 3 },
            ],
        },
    ],
    topFixes: [{ id: "mcp-server", name: "MCP server <b>", estScoreGain: 8.9, recommendation: "Build one." }],
};

describe("auditSummary", () => {
    it("gives the score, each layer, the failing checks and the top fixes", () => {
        const text = auditSummary("Live site", AUDIT);
        expect(text).toContain("## Live site: 14/100 (F)");
        expect(text).toContain("| Discovery | 4/12 |");
        expect(text).toContain("- fail: llms.txt \\| root (llms-txt-exists)");
        expect(text).not.toContain("ARD discovery (ard-catalog)");
        expect(text).not.toContain("MCP registry");
        expect(text).toContain("1. MCP server &lt;b&gt; (about +8.9): Build one.");
        expect(text).toContain("https://ora.ai/vehpus.github.io");
    });

    it("shows the whole result when it isn't the domain audit's shape", () => {
        const text = auditSummary("WebMCP", { score: 100, grade: "A+", tools: [{ name: "load_sample" }] });
        expect(text).toContain("## WebMCP: 100/100 (A+)");
        expect(text).toContain('"name": "load_sample"');
    });

    it("reports an error payload, or a file that isn't JSON, without failing", () => {
        expect(auditSummary("Live site", { error: { code: "API_ERROR", message: "fetch failed" } })).toContain(
            "ora could not score it: API_ERROR: fetch failed"
        );
        expect(auditSummary("WebMCP", undefined)).toContain("No result");
    });
});
