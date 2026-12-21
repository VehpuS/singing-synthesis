import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { TOOLS } from "../agentTools/definitions";

// e2e/webmcp-evals/schema.json: the tools as the webmcp-evals runner reads them (task 3.8), generated from the same
// definitions the page registers. `npm run agent-docs` rewrites it.
const SCHEMA_FILE = resolve(__dirname, "../../e2e/webmcp-evals/schema.json");
const schema = `${JSON.stringify({ tools: Object.values(TOOLS) }, null, 4)}\n`;

describe("webmcp-evals schema.json", () => {
    if (process.env.UPDATE_AGENT_DOCS) writeFileSync(SCHEMA_FILE, schema);

    it("matches the tool definitions", () => {
        expect(existsSync(SCHEMA_FILE), "run npm run agent-docs").toBe(true);
        expect(readFileSync(SCHEMA_FILE, "utf8")).toBe(schema);
    });

    it("names every tool the evals call", () => {
        const evals = JSON.parse(readFileSync(resolve(SCHEMA_FILE, "../evals.json"), "utf8")) as unknown[];
        const called = new Set<string>();
        const walk = (step: unknown) => {
            if (!step || typeof step !== "object") return;
            const { functionName, ordered, unordered } = step as {
                functionName?: string;
                ordered?: unknown[];
                unordered?: unknown[];
            };
            if (functionName) called.add(functionName);
            [...(ordered ?? []), ...(unordered ?? [])].forEach(walk);
        };
        for (const test of evals as Array<{ expectedCall: unknown[] }>) test.expectedCall.forEach(walk);
        expect([...called].filter((name) => !(name in TOOLS))).toEqual([]);
        expect(Object.keys(TOOLS).filter((name) => !called.has(name)), "every tool has a case").toEqual([]);
    });
});
