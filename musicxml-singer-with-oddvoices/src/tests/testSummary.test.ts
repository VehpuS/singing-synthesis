import { describe, expect, it } from "vitest";

// @ts-expect-error: a plain ES module with no types; the CI jobs run it as is.
import { testSummary } from "../../scripts/ci/test-summary.mjs";

// The summary each CI test job writes from its JSON report (openspec/changes/e2e-browser-tests, task 4.6): report only,
// so it must turn any report, or none, into something readable, and never call a failed run a pass.

const ROOT = "/repo/app";

const unitFile = (name: string, statuses: string[], extra = {}) => ({
    name: `${ROOT}/${name}`,
    status: statuses.includes("failed") ? "failed" : "passed",
    message: "",
    endTime: 63_000,
    assertionResults: statuses.map((status, i) => ({
        ancestorTitles: ["", "a group"],
        title: `test ${i}`,
        status,
        failureMessages: status === "failed" ? ["expected 60 to be 62\n    at line 3"] : [],
    })),
    ...extra,
});

const unitReport = (...testResults: object[]) => ({ startTime: 1_000, success: true, testResults });

const scenario = (title: string, tests: object[]) => ({ title, file: "mixer.spec.ts", tests });
const inProject = (projectName: string, status: string, extra = {}) => ({
    projectName,
    status,
    expectedStatus: "passed",
    annotations: [],
    results: [{}],
    ...extra,
});
const browserReport = (specs: object[], extra = {}) => ({
    stats: { duration: 840_000 },
    errors: [],
    suites: [{ title: "mixer.spec.ts", file: "mixer.spec.ts", specs: [], suites: [{ title: "mixer", specs }] }],
    ...extra,
});

describe("testSummary for unit tests", () => {
    it("counts files and tests by folder, and lists every file", () => {
        const text = testSummary(
            "vitest",
            "Unit tests",
            unitReport(
                unitFile("src/oddVoiceJSON/tests/a.test.ts", ["passed", "passed"]),
                unitFile("src/oddVoiceJSON/tests/deep/b.test.ts", ["passed", "skipped"]),
                unitFile("src/help/c.test.tsx", ["passed"])
            ),
            ROOT
        );
        expect(text).toContain("## ✅ Unit tests: 4 passed, 1 skipped");
        expect(text).toContain("3 test files · 1 min 2 s");
        expect(text).toContain("| Folder | Files | Passed | Failed | Skipped |");
        expect(text).toContain("| src/oddVoiceJSON | 2 | 3 | 0 | 1 |");
        expect(text).toContain("| src/oddVoiceJSON/tests/a.test.ts | 2 | 0 | 0 |");
        expect(text).not.toContain("### Failed");
    });

    it("names each failed test with the first line of its error", () => {
        const text = testSummary(
            "vitest",
            "Unit tests",
            { ...unitReport(unitFile("src/help/c.test.tsx", ["passed", "failed"])), success: false },
            ROOT
        );
        expect(text).toContain("## ❌ Unit tests: 1 passed, 1 failed");
        expect(text).toContain("- **a group › test 1**, src/help/c.test.tsx: expected 60 to be 62\n");
    });

    it("reports a file that couldn't be loaded, which has no failed test of its own", () => {
        const broken = unitFile("src/help/c.test.tsx", [], { status: "failed", message: "Cannot find module 'x'" });
        const text = testSummary("vitest", "Unit tests", unitReport(broken, unitFile("src/a.test.ts", ["passed"])), ROOT);
        expect(text).toContain("## ❌ Unit tests");
        expect(text).toContain("- src/help/c.test.tsx: Cannot find module 'x'");
    });
});

describe("testSummary for browser tests", () => {
    it("counts by browser and screen, and shows each file in each of them", () => {
        const text = testSummary(
            "playwright",
            "Fast lane",
            browserReport([
                scenario("mutes", [inProject("chromium-desktop", "expected"), inProject("webkit-desktop", "expected")]),
                scenario("drops a file", [
                    inProject("chromium-desktop", "expected"),
                    inProject("webkit-desktop", "skipped", {
                        annotations: [{ type: "skip", description: "no drag | drop" }],
                    }),
                ]),
            ])
        );
        expect(text).toContain("## ✅ Fast lane: 3 passed, 1 skipped");
        expect(text).toContain("1 test file · 2 browser and screen combinations · 14 min 0 s");
        expect(text).toContain("| chromium-desktop | 2 | 0 | 0 |");
        expect(text).toContain("| webkit-desktop | 1 | 0 | 1 |");
        expect(text).toContain("| mixer.spec.ts | ✅ 2 | ✅ 1, 1 skipped |");
        expect(text).toContain("Why 1 test was skipped");
        expect(text).toContain("- no drag \\| drop: 1");
    });

    it("lists failed and flaky scenarios with their browser and screen", () => {
        const text = testSummary(
            "playwright",
            "Fast lane",
            browserReport([
                scenario("solos <a part>", [
                    inProject("chromium-desktop", "unexpected", {
                        results: [{ error: { message: "\u001b[31mTimed out\u001b[39m\nCall log" } }],
                    }),
                    inProject("webkit-desktop", "flaky"),
                ]),
            ])
        );
        expect(text).toContain("## ❌ Fast lane: 0 passed, 1 failed, 1 flaky");
        expect(text).toContain("- **mixer › solos &lt;a part&gt;**, mixer.spec.ts (chromium-desktop): Timed out\n");
        expect(text).toContain("### Flaky");
        expect(text).toContain("| mixer.spec.ts | ❌ 1 of 1 failed | 1 flaky |");
    });

    it("says which passes are known failures", () => {
        const known = inProject("full-chromium-desktop", "expected", { expectedStatus: "failed" });
        const text = testSummary("playwright", "Full lane", browserReport([scenario("sings a chord", [known])]));
        expect(text).toContain("Known failures counted as passed (1)");
        expect(text).toContain("- mixer › sings a chord, mixer.spec.ts: full-chromium-desktop");
    });

    it("is not a pass when the run broke outside a test, or ran nothing", () => {
        const broken = browserReport([scenario("mutes", [inProject("chromium-desktop", "expected")])], {
            errors: [{ message: "Timed out waiting for the web server" }],
        });
        const text = testSummary("playwright", "Fast lane", broken);
        expect(text).toContain("## ❌ Fast lane");
        expect(text).toContain("- Timed out waiting for the web server");
        expect(testSummary("playwright", "Fast lane", browserReport([]))).toContain("## ❌ Fast lane: 0 passed");
    });
});

it("says so when there is no report", () => {
    expect(testSummary("vitest", "Unit tests", undefined)).toContain("## ⚠️ Unit tests: no results");
});
