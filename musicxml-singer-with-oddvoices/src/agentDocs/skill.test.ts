import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { SKILL } from "./content";
import { renderSkillMd, skillPath } from "./generate";
import { TOOLS } from "../agentTools/definitions";

// The Agent Skill (openspec/changes/agent-access, tasks 4.1 and 4.4, design Decision 11). It lives at the repo root in
// skills/singing-synthesis/, the layout `npx skills add VehpuS/singing-synthesis` reads. `versions.json` records each
// released version's SHA-256, so a version's text never changes once released: change the text, raise
// SKILL.version in content.ts, and run `npm run agent-docs`.

const skillDir = resolve(__dirname, "../../../skills", SKILL.name);
const skillFile = resolve(skillDir, "SKILL.md");
const versionsPath = resolve(skillDir, "versions.json");
const skill = renderSkillMd();
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

const readVersions = (): Record<string, string> =>
    existsSync(versionsPath) ? JSON.parse(readFileSync(versionsPath, "utf8")) : {};

if (process.env.UPDATE_AGENT_DOCS) {
    const versions = readVersions();
    const released = versions[SKILL.version];
    if (released && released !== sha256(skill)) {
        throw new Error(
            `The skill's text changed but version ${SKILL.version} is already released: raise SKILL.version`
        );
    }
    writeFileSync(skillFile, skill);
    writeFileSync(versionsPath, JSON.stringify({ ...versions, [SKILL.version]: sha256(skill) }, null, 4) + "\n");
}

/** The YAML front matter's top-level `key: value` lines. */
const frontMatter = (text: string) => {
    const match = text.match(/^---\n([\s\S]*?)\n---\n/);
    return match ? match[1] : "";
};

describe("the Agent Skill", () => {
    it("is checked in as generated (run `npm run agent-docs` to rewrite it)", () => {
        expect(readFileSync(skillFile, "utf8")).toBe(skill);
    });

    it("records this version's text, and no released version's text has changed", () => {
        const versions = readVersions();
        expect(versions[SKILL.version], `version ${SKILL.version} is not in versions.json`).toBe(sha256(skill));
    });

    it("serves every released version under the site, unchanged", () => {
        const publicDir = resolve(__dirname, "../../public");
        for (const [version, digest] of Object.entries(readVersions())) {
            const served = resolve(publicDir, skillPath(version));
            expect(existsSync(served), `public/${skillPath(version)}`).toBe(true);
            expect(sha256(readFileSync(served, "utf8")), `public/${skillPath(version)}`).toBe(digest);
        }
    });

    it("has a valid version number", () => {
        expect(SKILL.version).toMatch(/^\d+\.\d+\.\d+$/);
        expect(frontMatter(skill)).toContain(`version: "${SKILL.version}"`);
    });

    it("names itself as the Agent Skills specification asks: matching its folder, lowercase and hyphens", () => {
        const name = frontMatter(skill).match(/^name: (.+)$/m)?.[1];
        expect(name).toBe(SKILL.name);
        expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(name!.length).toBeLessThanOrEqual(64);
    });

    it("keeps the description within 1,024 characters", () => {
        const description = frontMatter(skill)
            .match(/^description: >-\n((?: {2}.*\n?)+)/m)?.[1]
            .split("\n")
            .map((line) => line.trim())
            .join(" ")
            .trim();
        expect(description).toBeTruthy();
        expect(description!.length).toBeLessThanOrEqual(1024);
    });

    it("lists the tools the page offers, from their definitions", () => {
        expect(renderSkillMd([])).not.toContain("## With WebMCP tools");
        expect(skill).toContain("## With WebMCP tools");
        for (const name of Object.keys(TOOLS)) expect(skill).toContain(`- \`${name}\`: `);
    });
});
