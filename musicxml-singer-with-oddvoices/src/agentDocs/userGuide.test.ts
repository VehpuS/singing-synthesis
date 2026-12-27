import { readFileSync } from "fs";
import { resolve } from "path";
import { describe, expect, it } from "vitest";

import { GUIDE } from "../help/guide";
import { AGENT_POINTERS, HELP_URL, SKILL_FILE } from "./content";
import { renderAgentsMd, renderLlmsTxt, renderUseMd } from "./generate";
import { renderDescriptionHtml, renderHeadHtml } from "./indexHtml";

// openspec/changes/user-guide, task 2.1: use.md is the Help guide in markdown, and the agent files and the page point
// people to Help and agents to the agent instructions.

describe("use.md", () => {
    const useMd = renderUseMd();

    it("has every section of the guide, with its steps and lists", () => {
        for (const section of GUIDE.filter((section) => !section.peopleOnly)) {
            expect(useMd).toContain(`\n## ${section.title}\n`);
            for (const block of section.blocks) {
                if (block.kind === "paragraph") expect(useMd).toContain(block.text);
                if (block.kind === "steps" || block.kind === "list") {
                    for (const item of block.items) expect(useMd).toContain(item);
                }
            }
        }
    });

    it("leaves out what is for people only", () => {
        const left = GUIDE.filter((section) => section.peopleOnly);
        expect(left.length).toBeGreaterThan(0);
        for (const section of left) expect(useMd).not.toContain(section.title);
    });

    it("keeps the samples and names the in-app guide", () => {
        expect(useMd).toContain("\n## Samples\n");
        expect(useMd).toContain("?sample=satb-short");
        expect(useMd).toContain(HELP_URL);
    });

    it("is what public/ serves", () => {
        expect(readFileSync(resolve(__dirname, "../../public/use.md"), "utf8")).toBe(useMd);
    });
});

describe("pointers", () => {
    it("llms.txt and agents.md send people to Help", () => {
        expect(renderLlmsTxt()).toContain(`[Help](${HELP_URL})`);
        expect(renderAgentsMd()).toContain(HELP_URL);
    });

    it("the page's description links Help and the agent instructions, and <head> links use.md as help", () => {
        const description = renderDescriptionHtml();
        expect(description).toContain("<h2>Using it with an AI agent</h2>");
        expect(description).toContain('href="./#help"');
        for (const pointer of AGENT_POINTERS) expect(description).toContain(`href="${pointer.href}"`);
        expect(AGENT_POINTERS.map((pointer) => pointer.href)).toEqual(["agents.md", "llms.txt", SKILL_FILE]);
        expect(renderHeadHtml()).toContain('<link rel="help" type="text/markdown" href="use.md" />');
    });
});
