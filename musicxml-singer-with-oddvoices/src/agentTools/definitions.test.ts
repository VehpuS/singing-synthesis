import { describe, expect, it } from "vitest";

import { TOOLS } from "./definitions";

// The WebMCP Tools design skill's budgets (build-webmcp-tools, references/tool-design.md § Budgets).
const parameterDescriptions = (schema: unknown): string[] => {
    if (!schema || typeof schema !== "object") return [];
    const { properties, items } = schema as { properties?: Record<string, unknown>; items?: unknown };
    return [
        ...Object.values(properties ?? {}).flatMap((property) => {
            const description = (property as { description?: string }).description;
            return [...(description ? [description] : []), ...parameterDescriptions(property)];
        }),
        ...parameterDescriptions(items),
    ];
};

describe("tool definitions", () => {
    it.each(Object.values(TOOLS))("$name keeps to the budgets", (tool) => {
        expect(tool.name.length).toBeLessThanOrEqual(30);
        expect(tool.description.length).toBeLessThanOrEqual(500);
        expect(tool.description).toMatch(/\. Use (when|before|for) /);
        for (const description of parameterDescriptions(tool.inputSchema)) {
            expect(description.length, description).toBeLessThanOrEqual(150);
        }
        for (const name of Object.keys((tool.inputSchema as { properties: object }).properties)) {
            expect(name.length).toBeLessThanOrEqual(30);
        }
    });

    it("declares annotations only when true", () => {
        for (const tool of Object.values(TOOLS)) {
            const annotations = (tool as { annotations?: Record<string, boolean> }).annotations ?? {};
            for (const value of Object.values(annotations)) expect(value).toBe(true);
        }
    });
});
