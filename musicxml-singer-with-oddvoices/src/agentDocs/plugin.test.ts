import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { PLUGIN, SKILL } from "./content";
import { MARKETPLACE, renderMarketplaceJson, renderPluginFiles, renderSkillMd } from "./generate";

// The skills-only plugin for Anthropic's and ChatGPT's directories (openspec/changes/agent-access, task 4.5, design
// Decision 13), generated into agent-plugin/ at the repository root. `npm run agent-docs` rewrites it. The rules
// below are the ones the directories' validators state (Claude's pre-submission checklist, OpenAI's guide to
// submitting a Claude plugin).

const pluginDir = resolve(__dirname, "../../../agent-plugin");
const files = renderPluginFiles();
const marketplacePath = resolve(__dirname, "../../..", MARKETPLACE.file);

if (process.env.UPDATE_AGENT_DOCS) {
    mkdirSync(dirname(marketplacePath), { recursive: true });
    writeFileSync(marketplacePath, renderMarketplaceJson());
    for (const [file, text] of Object.entries(files)) {
        mkdirSync(dirname(resolve(pluginDir, file)), { recursive: true });
        writeFileSync(resolve(pluginDir, file), text);
    }
}

const listFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? listFiles(resolve(dir, entry.name)) : [relative(pluginDir, resolve(dir, entry.name))]
    );

describe("the agent store plugin", () => {
    it.each(Object.keys(files))("agent-plugin/%s is up to date", (file) => {
        expect(readFileSync(resolve(pluginDir, file), "utf8")).toBe(files[file]);
    });

    it("holds only the generated files", () => {
        expect(listFiles(pluginDir).sort()).toEqual(Object.keys(files).sort());
    });

    it("carries the published skill, byte for byte", () => {
        const published = readFileSync(resolve(__dirname, "../../../skills", SKILL.name, "SKILL.md"), "utf8");
        expect(files[`skills/${SKILL.name}/SKILL.md`]).toBe(published);
        expect(files[`skills/${SKILL.name}/SKILL.md`]).toBe(renderSkillMd());
    });

    it("has a manifest the directories accept: a valid name, a description, an author, a version and a license", () => {
        const manifest = JSON.parse(files[".claude-plugin/plugin.json"]);
        expect(manifest.name).toBe(PLUGIN.name);
        expect(manifest.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(manifest.name.length).toBeLessThanOrEqual(64);
        expect(["claude", "anthropic", "official", "plugin", "mcp", "test"]).not.toContain(manifest.name);
        expect(manifest.description).toBeTruthy();
        expect(manifest.author.name).toBeTruthy();
        expect(manifest.version).toBe(SKILL.version);
        expect(manifest.license).toBeTruthy();
        // Agent Plugins 1.1.0: its identifier, and only the top-level fields that spec permits.
        expect(manifest.$schema).toBe("https://agent-plugins.org/schemas/1.1.0/plugin.schema.json");
        const permitted = [
            "$schema",
            "name",
            "displayName",
            "version",
            "description",
            "author",
            "homepage",
            "repository",
            "license",
            "privacyPolicyUrl",
            "termsOfServiceUrl",
            "keywords",
            "extensions",
        ];
        expect(Object.keys(manifest).filter((key) => !permitted.includes(key))).toEqual([]);
        // Skills only: nothing that runs code or that OpenAI's conversion removes.
        for (const key of ["hooks", "mcpServers", "commands", "agents", "userConfig", "lspServers", "apps"]) {
            expect(manifest).not.toHaveProperty(key);
        }
    });

    it("is listed by the repository's marketplace, at its version, with the install lines in its README", () => {
        expect(readFileSync(marketplacePath, "utf8")).toBe(renderMarketplaceJson());
        const marketplace = JSON.parse(renderMarketplaceJson());
        expect(marketplace.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(marketplace.owner.name).toBeTruthy();
        expect(marketplace.plugins).toEqual([
            expect.objectContaining({ name: PLUGIN.name, source: "./agent-plugin", version: SKILL.version }),
        ]);
        expect(files["README.md"]).toContain(`/plugin install ${PLUGIN.name}@${MARKETPLACE.name}`);
    });

    it("has a README of at least 40 words outside code blocks", () => {
        const prose = files["README.md"].replace(/```[\s\S]*?```/g, "");
        expect(prose.split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(40);
    });

    it("keeps every file small and named so Windows and macOS both accept it", () => {
        for (const [file, text] of Object.entries(files)) {
            expect(Buffer.byteLength(text), file).toBeLessThan(256 * 1024);
            expect(file).toMatch(/^[A-Za-z0-9._/-]+$/);
        }
        expect(existsSync(pluginDir)).toBe(true);
    });
});
