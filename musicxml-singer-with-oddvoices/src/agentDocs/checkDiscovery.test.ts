// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { transformIndexHtml } from "./indexHtml";
// @ts-expect-error: a plain ES module with no types; the root repo's CI runs it as is.
import { checkDiscovery } from "../../scripts/agent-docs/check-discovery.mjs";

// Spec: agent-discovery, the discovery check (openspec/changes/agent-access, design Decision 10, task 6.4.1). The
// fixtures are the real generated files: this site's public/ under /singing-synthesis/, the page as the build serves
// it, and root files joined from public/agent-root/ the way VehpuS.github.io builds them.

const SITE = "https://vehpus.github.io/singing-synthesis/";
const HOST = "https://vehpus.github.io";
const PUBLIC = resolve(__dirname, "../../public");

const filesUnder = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? filesUnder(path) : [path];
    });

type Served = { status?: number; type?: string; body?: string; location?: string };

const TYPES: Record<string, string> = {
    txt: "text/plain; charset=utf-8",
    md: "text/markdown; charset=utf-8",
    xml: "application/xml",
    json: "application/json; charset=utf-8",
    html: "text/html; charset=utf-8",
};

const goodHost = (): Map<string, Served> => {
    const served = new Map<string, Served>();
    for (const file of filesUnder(PUBLIC)) {
        const path = relative(PUBLIC, file).split("\\").join("/");
        if (/\.(md|txt|json|xml)$/.test(path)) {
            served.set(`${SITE}${path}`, { body: readFileSync(file, "utf8") });
        }
    }
    const html = transformIndexHtml(readFileSync(resolve(__dirname, "../../index.html"), "utf8"));
    served.set(SITE, { body: html, type: TYPES.html });
    // The root files, as VehpuS.github.io joins them from this site's pieces.
    const root = (file: string) => readFileSync(join(PUBLIC, "agent-root", file), "utf8");
    const catalog = JSON.stringify({ specVersion: "1.0", entries: [JSON.parse(root("ai-catalog-entry.json"))] });
    served.set(`${HOST}/robots.txt`, { body: `# robots.txt\n\n${root("robots.txt")}` });
    served.set(`${HOST}/.well-known/ai-catalog.json`, { body: catalog });
    served.set(`${HOST}/.well-known/ard.json`, { body: catalog });
    served.set(`${HOST}/.well-known/agent-skills/index.json`, {
        body: JSON.stringify({ skills: [JSON.parse(root("agent-skills-entry.json"))] }),
    });
    served.set(`${HOST}/.well-known/poppy.json`, {
        body: JSON.stringify({
            protocol_version: "1.0",
            organization: { name: "VehpuS", domain: "vehpus.github.io" },
            web: {},
        }),
    });
    return served;
};

const fetchFrom = (served: Map<string, Served>) => async (url: string) => {
    const file = served.get(url);
    if (!file) return new Response("Not found", { status: 404, headers: { "content-type": "text/html" } });
    const headers: Record<string, string> = {
        "content-type": file.type ?? TYPES[new URL(url).pathname.split(".").pop() ?? ""] ?? "application/octet-stream",
    };
    if (file.location) headers.location = file.location;
    return new Response(file.body ?? "", { status: file.status ?? 200, headers });
};

const check = (
    served: Map<string, Served>,
    options: { closedTo?: string[]; hasSkill?: boolean } = {}
): Promise<string[]> => checkDiscovery({ site: SITE, fetchImpl: fetchFrom(served), ...options });

/** The good host with this site closed to training crawlers, as another site on the host is. */
const closedHost = (crawlers: string[]) => {
    const served = goodHost();
    const group = [...crawlers.map((crawler) => `User-agent: ${crawler}`), "Disallow: /singing-synthesis/"];
    served.set(`${HOST}/robots.txt`, { body: `${served.get(`${HOST}/robots.txt`)!.body}\n${group.join("\n")}\n` });
    return served;
};

/** The good host without this site's skill: not in its catalog, and not in the root index. */
const hostWithoutSkill = () => {
    const served = goodHost();
    const catalog = JSON.parse(served.get(`${SITE}ai-catalog.json`)!.body!);
    catalog.entries = catalog.entries.filter((entry: { type: string }) => entry.type !== "application/agent-skills+md");
    served.set(`${SITE}ai-catalog.json`, { body: JSON.stringify(catalog) });
    served.set(`${HOST}/.well-known/agent-skills/index.json`, { body: JSON.stringify({ skills: [] }) });
    return served;
};

const skillUrl = () => JSON.parse(goodHost().get(`${SITE}ai-catalog.json`)!.body!).entries[0].url as string;

describe("the discovery check", () => {
    it("passes the files this site generates, joined at the root", async () => {
        expect(await check(goodHost())).toEqual([]);
    });

    it("passes a page whose <link> tags are split over several lines, as a formatter writes them", async () => {
        const served = goodHost();
        const body = served.get(SITE)!.body!.replace(/<link rel=/g, "<link\n      rel=");
        expect(body).toContain('<link\n      rel="sitemap"');
        served.set(SITE, { ...served.get(SITE), body });
        expect(await check(served)).toEqual([]);
    });

    it("fails on a missing file", async () => {
        const served = goodHost();
        served.delete(`${SITE}llms.txt`);
        expect(await check(served)).toContain(`${SITE}llms.txt: llms.txt: expected status 200, got 404`);
    });

    it("fails on a wrong content type", async () => {
        const served = goodHost();
        served.set(`${HOST}/.well-known/ard.json`, {
            ...served.get(`${HOST}/.well-known/ard.json`),
            type: "text/html",
        });
        expect((await check(served)).join("\n")).toMatch(
            /ard\.json: the root ard\.json: expected a content type matching/
        );
    });

    it("fails when robots.txt hides the page from a crawler", async () => {
        const served = goodHost();
        const robots = served.get(`${HOST}/robots.txt`)!.body!;
        served.set(`${HOST}/robots.txt`, { body: `${robots}\nUser-agent: GPTBot\nDisallow: /singing-synthesis/\n` });
        expect((await check(served)).join("\n")).toContain(`blocks GPTBot from ${SITE}`);
    });

    it("fails when a nested catalog entry points to a file that isn't there", async () => {
        const served = goodHost();
        served.delete(skillUrl());
        expect((await check(served)).join("\n")).toMatch(
            /a catalog entry \(urn:air:[^)]*skill\): expected status 200, got 404/
        );
    });

    it("fails on a redirect to another host", async () => {
        const served = goodHost();
        served.set(`${HOST}/.well-known/ai-catalog.json`, {
            status: 301,
            location: "https://example.com/catalog.json",
        });
        expect((await check(served)).join("\n")).toContain(
            "redirects to another host (https://example.com/catalog.json)"
        );
    });

    it("fails when the skills index's digest doesn't match the skill", async () => {
        const served = goodHost();
        served.set(skillUrl(), { body: `${served.get(skillUrl())!.body}\nchanged\n` });
        const changed = createHash("sha256")
            .update(`${goodHost().get(skillUrl())!.body}\nchanged\n`)
            .digest("hex");
        expect((await check(served)).join("\n")).toContain(`doesn't match the skill (sha256:${changed})`);
    });

    it("fails when poppy.json names another domain", async () => {
        const served = goodHost();
        served.set(`${HOST}/.well-known/poppy.json`, {
            body: JSON.stringify({
                protocol_version: "1.0",
                organization: { name: "X", domain: "example.com" },
                web: {},
            }),
        });
        expect((await check(served)).join("\n")).toContain(
            'organization.domain is "example.com", not "vehpus.github.io"'
        );
    });

    it("passes a site that is closed to the crawlers it says", async () => {
        const closedTo = ["GPTBot", "ClaudeBot", "Bytespider"];
        expect(await check(closedHost(closedTo), { closedTo })).toEqual([]);
    });

    it("fails when a crawler the site is closed to can get in", async () => {
        const failures = await check(closedHost(["GPTBot"]), { closedTo: ["GPTBot", "CCBot"] });
        expect(failures.join("\n")).toContain(`lets CCBot fetch ${SITE}, which this site is closed to`);
        expect(failures.join("\n")).not.toContain("GPTBot");
    });

    it("fails when a site closed to some crawlers also blocks one it doesn't name", async () => {
        const failures = await check(closedHost(["GPTBot", "Claude-SearchBot"]), { closedTo: ["GPTBot"] });
        expect(failures.join("\n")).toContain(`blocks Claude-SearchBot from ${SITE}`);
    });

    it("passes a site that says it has no skill, and fails one that doesn't say so", async () => {
        expect(await check(hostWithoutSkill(), { hasSkill: false })).toEqual([]);
        expect((await check(hostWithoutSkill())).join("\n")).toContain("has no entry for this site's skill");
    });

    it("fails when a site said to have no skill lists one", async () => {
        expect((await check(goodHost(), { hasSkill: false })).join("\n")).toContain("run without --no-skill");
    });

    it("fetches the canonical host's files from another origin when asked, for a local server", async () => {
        const served = goodHost();
        const local = new Map([...served].map(([url, file]) => [url.replace(HOST, "http://localhost:4180"), file]));
        expect(
            await checkDiscovery({ site: SITE, origin: "http://localhost:4180", fetchImpl: fetchFrom(local) })
        ).toEqual([]);
    });
});
