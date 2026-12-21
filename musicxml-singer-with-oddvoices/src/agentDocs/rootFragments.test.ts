import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { BASE_PATH, SITE_URL, SKILL } from "./content";
import { ROOT_FRAGMENTS_DIR, SKILL_DESCRIPTION, renderRootFragments, renderSkillMd, skillPath } from "./generate";

// This site's pieces of the files at https://vehpus.github.io/ (openspec/changes/agent-access, tasks 4.4 and 5.1). The
// VehpuS.github.io repo fetches them from public/agent-root/ and joins every site's pieces, so each site's rules stay
// in its own repo (design Decision 1). `npm run agent-docs` rewrites them.

const publicDir = resolve(__dirname, "../../public");
const fragments = await renderRootFragments();
const fragment = (name: string) => fragments[`${ROOT_FRAGMENTS_DIR}/${name}`];

if (process.env.UPDATE_AGENT_DOCS) {
    for (const [file, text] of Object.entries(fragments)) {
        mkdirSync(dirname(resolve(publicDir, file)), { recursive: true });
        writeFileSync(resolve(publicDir, file), text);
    }
}

describe("this site's pieces of the root files", () => {
    it.each(Object.keys(fragments))("public/%s is up to date", (file) => {
        expect(readFileSync(resolve(publicDir, file), "utf8")).toBe(fragments[file]);
    });

    it("keeps its robots.txt block to its own path, between lines naming the site", () => {
        const lines = fragment("robots.txt").trim().split("\n");
        expect(lines[0]).toBe(`# begin ${SKILL.name}`);
        expect(lines.at(-1)).toBe(`# end ${SKILL.name}`);
        for (const line of lines.filter((l) => /^(Allow|Disallow):/i.test(l))) {
            expect(line.split(":")[1].trim().startsWith(BASE_PATH), line).toBe(true);
        }
        expect(lines).toContain(`Sitemap: ${SITE_URL}sitemap.xml`);
    });

    it("points the root catalog at this site's own catalog", () => {
        const entry = JSON.parse(fragment("ai-catalog-entry.json"));
        expect(entry.type).toBe("application/ai-catalog+json");
        expect(entry.url).toBe(`${SITE_URL}ai-catalog.json`);
        expect(entry.identifier).toMatch(/^urn:air:vehpus\.github\.io:singing-synthesis:catalog$/);
    });

    it("lists the skill for the root skills index with the digest of the file it serves", () => {
        const entry = JSON.parse(fragment("agent-skills-entry.json"));
        expect(entry.name).toBe(SKILL.name);
        expect(entry.type).toBe("skill-md");
        expect(entry.url).toBe(`${SITE_URL}${skillPath()}`);
        const served = readFileSync(resolve(publicDir, skillPath()));
        expect(entry.digest).toBe(`sha256:${createHash("sha256").update(served).digest("hex")}`);
        expect(entry.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
        expect(served.toString("utf8")).toBe(renderSkillMd());
    });

    it("gives the index the skill's own description, within 1,024 characters", () => {
        const entry = JSON.parse(fragment("agent-skills-entry.json"));
        expect(entry.description).toBe(SKILL_DESCRIPTION);
        expect(entry.description.length).toBeLessThanOrEqual(1024);
    });
});
