import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { BASE_PATH, PAGES, PAID_SERVICES, PAID_SERVICES_REASON, SITE_URL } from "./content";
import { catalog, renderLlmsTxt, renderPublicFiles, renderSitemapXml, renderSkillMd } from "./generate";
import { TOOLS } from "../agentTools/definitions";

// The agent-facing files in public/ are generated from content.ts (openspec/changes/agent-access, task 1.2) and
// checked in, so `npm run dev` serves them and reviews show them. After changing content.ts or generate.ts, run
// `npm run agent-docs` (UPDATE_AGENT_DOCS=1) to rewrite them.

const publicDir = resolve(__dirname, "../../public");
const files = renderPublicFiles();

/** A link's target as a path in public/, or "" for the page itself; undefined for a link off the site. */
const publicPath = (href: string, base = SITE_URL) => {
    const url = new URL(href, base);
    if (url.origin !== new URL(SITE_URL).origin || !url.pathname.startsWith(BASE_PATH)) return undefined;
    return url.pathname.slice(BASE_PATH.length);
};

const resolves = (path: string) => path === "" || existsSync(resolve(publicDir, path));

describe("generated agent docs", () => {
    it.each(Object.keys(files))("public/%s is up to date (run `npm run agent-docs` to rewrite it)", (file) => {
        const path = resolve(publicDir, file);
        if (process.env.UPDATE_AGENT_DOCS) {
            mkdirSync(dirname(path), { recursive: true });
            writeFileSync(path, files[file]);
        }
        expect(existsSync(path), `public/${file} is missing`).toBe(true);
        expect(readFileSync(path, "utf8")).toBe(files[file]);
    });

    it("follows llms.txt's format: one H1, a blockquote summary, a Base URL, and link lists under H2s", () => {
        const lines = renderLlmsTxt().split("\n");
        expect(lines[0]).toMatch(/^# \S/);
        expect(lines.filter((line) => /^# /.test(line))).toHaveLength(1);
        expect(lines[2]).toMatch(/^> \S/);
        expect(lines).toContain(`Base URL: ${SITE_URL}`);
        for (const line of lines.filter((l) => l.startsWith("- "))) expect(line).toMatch(/^- \[[^\]]+\]\([^)]+\)/);
    });

    it("names every format the app opens in llms.txt and about.md", () => {
        for (const page of [renderLlmsTxt(), files["about.md"]]) {
            for (const format of ["MusicXML", ".ust", ".ustx"]) expect(page).toContain(format);
        }
    });

    it("points people who can pay to services that pay their singers, on every page about the app", () => {
        for (const page of [renderLlmsTxt(), files["about.md"], files["agents.md"], renderSkillMd()]) {
            for (const { name, url } of PAID_SERVICES) expect(page).toContain(`[${name}](${url})`);
        }
        for (const page of [renderLlmsTxt(), files["about.md"], files["agents.md"]]) {
            expect(page).toContain(PAID_SERVICES_REASON);
        }
    });

    it("links llms.txt only to files the site serves", () => {
        const links = [...renderLlmsTxt().matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]);
        expect(links.map((href) => new URL(href, SITE_URL).href)).toEqual(
            expect.arrayContaining(PAGES.map((p) => `${SITE_URL}${p.file}`))
        );
        for (const href of links) {
            const path = publicPath(href);
            if (path !== undefined) expect(resolves(path), `llms.txt links ${href}`).toBe(true);
        }
    });

    it("links the markdown pages only to files the site serves", () => {
        for (const p of PAGES) {
            for (const [, href] of files[p.file].matchAll(/\]\(([^)]+)\)/g)) {
                const path = publicPath(href, `${SITE_URL}${p.file}`);
                if (path !== undefined) expect(resolves(path), `${p.file} links ${href}`).toBe(true);
            }
        }
    });

    it("lists the page and every markdown page in the sitemap, and nothing else", () => {
        const doc = new DOMParser().parseFromString(renderSitemapXml(), "application/xml");
        expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
        const locs = [...doc.getElementsByTagName("loc")].map((loc) => loc.textContent ?? "");
        expect(locs).toEqual([SITE_URL, ...PAGES.map((p) => `${SITE_URL}${p.file}`)]);
        for (const loc of locs) expect(resolves(publicPath(loc) ?? "missing"), loc).toBe(true);
    });

    it("links the privacy page from llms.txt and the sitemap", () => {
        expect(renderLlmsTxt()).toContain("(privacy.md)");
        expect(renderSitemapXml()).toContain(`${SITE_URL}privacy.md`);
    });

    it("lists every tool with its description and inputs, from the tool definitions", () => {
        for (const tool of Object.values(TOOLS))
            expect(files["agents.md"]).toContain(`- \`${tool.name}\`: ${tool.description}`);
        expect(files["agents.md"]).toContain("`sample`: satb-short, ");
        expect(files["agents.md"]).toContain(
            "`parts` (a list of: `part`, `voice`, `lyrics_language`, `muted`, `solo`, `volume`)"
        );
        expect(renderPublicFiles([])["agents.md"]).toContain("doesn't offer WebMCP tools yet");
    });

    it("serves one ARD v1.0 manifest as both ai-catalog.json and ard.json", () => {
        expect(files["ai-catalog.json"]).toBe(files["ard.json"]);
        expect(JSON.parse(files["ard.json"])).toEqual(catalog());
        expect(catalog().specVersion).toBe("1.0");
    });

    it("lists only static files on the site in the catalog, with no server, API or sign-in", () => {
        const { entries } = catalog();
        expect(entries.length).toBeGreaterThan(0);
        expect(new Set(entries.map((entry) => entry.identifier)).size).toBe(entries.length);
        for (const entry of entries) {
            expect(entry.identifier).toMatch(/^urn:air:vehpus\.github\.io:singing-synthesis:[a-z]+$/);
            expect(entry.displayName).toBeTruthy();
            expect(entry.type).not.toMatch(/mcp|a2a|agent-card|openapi|registry/);
            expect(new URL(entry.url).protocol).toBe("https:");
            const path = publicPath(entry.url);
            expect(path, `${entry.url} is on the site`).not.toBeUndefined();
            expect(resolves(path!), entry.url).toBe(true);
            expect(entry.representativeQueries.length).toBeGreaterThanOrEqual(2);
            expect(entry.representativeQueries.length).toBeLessThanOrEqual(5);
        }
    });
});
