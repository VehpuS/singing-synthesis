#!/usr/bin/env node
// The discovery check (openspec/changes/agent-access, design Decision 10, task 6.4): walks the trail an agent follows
// from a host's root to this site's files, and fails on each break with the file, the step and what was expected.
//
//   node scripts/agent-docs/check-discovery.mjs [--origin http://localhost:4173] [--site https://vehpus.github.io/singing-synthesis/]
//
// `--site` is the site as its files name it (the canonical URL). `--origin` is where to fetch from, when that differs
// (a local server holding the Pages build under the base path and the root repo's files at /): every URL on the
// canonical host is fetched from the origin instead. Uses only Node's fetch and `robots-parser`, so the root repo's CI
// can run it from a pinned commit of this repository.

import { createHash } from "node:crypto";
import robotsParser from "robots-parser";

/** The crawlers the policy names (Decision 8): all allowed. `*` stands for every other. */
export const CRAWLERS = [
    "*",
    "GPTBot",
    "OAI-SearchBot",
    "ChatGPT-User",
    "ClaudeBot",
    "Claude-User",
    "Google-Extended",
    "PerplexityBot",
    "CCBot",
];

/** Content types an agent should get, by file extension. */
const TYPES = {
    txt: /^text\/plain/,
    md: /^text\/(markdown|plain)/,
    xml: /^(application|text)\/xml/,
    json: /^application\/json/,
    html: /^text\/html/,
};

const typeFor = (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/")) return TYPES.html;
    return TYPES[path.split(".").pop()];
};

/** A link as a fetch requests it: resolved, without its `#fragment`, which never reaches the server (`./#help`). */
const withoutFragment = (href, base) => {
    const url = new URL(href, base);
    url.hash = "";
    return url.toString();
};

/**
 * Runs every step and returns the failures (empty when the trail is whole). `fetchImpl` is the fetch to use; tests
 * pass one that serves fixtures.
 */
export async function checkDiscovery({ site, origin, fetchImpl = fetch }) {
    const siteUrl = new URL(site);
    const canonicalOrigin = siteUrl.origin;
    const failures = [];
    /** Records a failure; returns undefined, so a loader can `return fail(…)` for "nothing loaded". */
    const fail = (file, step, message) => {
        failures.push(`${file}: ${step}: ${message}`);
        return undefined;
    };
    const local = (url) =>
        origin && url.startsWith(canonicalOrigin) ? origin + url.slice(canonicalOrigin.length) : url;

    /** Fetches a URL on the trail, following redirects only on its own host. Returns `{ status, type, text }`. */
    const get = async (url) => {
        let target = url;
        for (let hop = 0; hop < 5; hop++) {
            let response;
            try {
                response = await fetchImpl(local(target), { redirect: "manual" });
            } catch (error) {
                return { status: 0, type: "", text: "", error: String(error) };
            }
            if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
                const next = new URL(response.headers.get("location"), target).toString();
                if (new URL(next).host !== new URL(target).host) {
                    return { status: response.status, type: "", text: "", crossHost: next };
                }
                target = next;
                continue;
            }
            return {
                status: response.status,
                type: response.headers.get("content-type") ?? "",
                text: await response.text(),
            };
        }
        return { status: 0, type: "", text: "", error: "too many redirects" };
    };

    /** Fetches and checks status and content type; returns the text, or undefined after recording the failure. */
    const load = async (url, step, { type = typeFor(url) } = {}) => {
        const response = await get(url);
        if (response.crossHost) return fail(url, step, `redirects to another host (${response.crossHost})`);
        if (response.status !== 200) {
            return fail(
                url,
                step,
                `expected status 200, got ${response.status}${response.error ? ` (${response.error})` : ""}`
            );
        }
        if (type && !type.test(response.type))
            fail(url, step, `expected a content type matching ${type}, got "${response.type}"`);
        return response.text;
    };
    const loadJson = async (url, step) => {
        const text = await load(url, step);
        if (text === undefined) return undefined;
        try {
            return JSON.parse(text);
        } catch (error) {
            return fail(url, step, `doesn't parse as JSON (${error.message})`);
        }
    };

    const page = siteUrl.toString();
    const at = (path) => new URL(path, page).toString();
    const siteCatalog = at("ai-catalog.json");
    const llms = at("llms.txt");
    const sitemap = at("sitemap.xml");

    // 5 first: the page names the files the rest walks.
    const html = await load(page, "the page");
    let skillUrl;
    const catalog = await loadJson(siteCatalog, "this site's catalog");
    for (const entry of catalog?.entries ?? []) {
        if (entry.type === "application/agent-skills+md") skillUrl = entry.url;
    }

    // 1. robots.txt at the root.
    const robotsUrl = `${canonicalOrigin}/robots.txt`;
    const robotsText = await load(robotsUrl, "robots.txt");
    if (robotsText !== undefined) {
        const robots = robotsParser(robotsUrl, robotsText);
        const targets = [
            page,
            llms,
            sitemap,
            siteCatalog,
            at("about.md"),
            at("use.md"),
            at("agents.md"),
            ...(skillUrl ? [skillUrl] : []),
        ];
        for (const crawler of CRAWLERS) {
            for (const target of targets) {
                if (robots.isAllowed(target, crawler) === false) {
                    fail(
                        robotsUrl,
                        "robots.txt",
                        `blocks ${crawler === "*" ? "every crawler" : crawler} from ${target}`
                    );
                }
            }
        }
        if (!robots.getSitemaps().includes(sitemap)) fail(robotsUrl, "robots.txt", `has no "Sitemap: ${sitemap}" line`);
    }

    // 2. The sitemap.
    const sitemapText = await load(sitemap, "sitemap.xml");
    if (sitemapText !== undefined) {
        const locations = [...sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
        if (locations.length === 0) fail(sitemap, "sitemap.xml", "lists no <loc>");
        for (const location of locations) await load(location, "a page the sitemap lists");
    }

    // 3. llms.txt and the pages it links.
    const llmsText = await load(llms, "llms.txt");
    if (llmsText !== undefined) {
        if (!/^# \S/.test(llmsText)) fail(llms, "llms.txt", 'should start with a "# " heading');
        if (!/^> \S/m.test(llmsText)) fail(llms, "llms.txt", 'has no "> " summary line');
        for (const [, href] of llmsText.matchAll(/\]\(([^)\s]+)\)/g)) {
            const url = withoutFragment(href, llms);
            if (new URL(url).origin === canonicalOrigin) await load(url, "a page llms.txt links");
        }
    }

    // 4. The root catalogs, their entry for this site, and what it lists.
    for (const file of ["ai-catalog.json", "ard.json"]) {
        const rootUrl = `${canonicalOrigin}/.well-known/${file}`;
        const root = await loadJson(rootUrl, `the root ${file}`);
        if (!root) continue;
        const nested = (root.entries ?? []).find((entry) => entry.url === siteCatalog);
        if (!nested) fail(rootUrl, `the root ${file}`, `has no entry pointing to ${siteCatalog}`);
        else if (nested.type !== "application/ai-catalog+json") {
            fail(
                rootUrl,
                `the root ${file}`,
                `this site's entry should have type application/ai-catalog+json, not ${nested.type}`
            );
        }
    }
    for (const entry of catalog?.entries ?? []) {
        const type = entry.type === "text/html" ? TYPES.html : typeFor(entry.url);
        await load(entry.url, `a catalog entry (${entry.identifier ?? entry.type})`, { type });
    }

    // 5. The page: the description, its JSON-LD and its links.
    if (html !== undefined) {
        const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
        if (blocks.length !== 1) fail(page, "the page", `expected one JSON-LD block, found ${blocks.length}`);
        for (const [, json] of blocks) {
            try {
                const data = JSON.parse(json);
                if (data["@type"] !== "WebApplication")
                    fail(page, "the page's JSON-LD", `@type is ${data["@type"]}, not WebApplication`);
            } catch (error) {
                fail(page, "the page's JSON-LD", `doesn't parse (${error.message})`);
            }
        }
        for (const rel of ["ai-catalog", "sitemap"]) {
            const href = html.match(new RegExp(`<link rel="${rel}"[^>]*href="([^"]+)"`))?.[1];
            if (!href) fail(page, "the page", `has no <link rel="${rel}">`);
            else await load(new URL(href, page).toString(), `the page's <link rel="${rel}">`);
        }
        const description = html.match(/<main class="agent-docs">[\s\S]*?<\/main>/)?.[0];
        if (!description) fail(page, "the page", 'has no <main class="agent-docs"> description');
        for (const [, href] of (description ?? "").matchAll(/href="([^"]+)"/g)) {
            const url = withoutFragment(href, page);
            if (new URL(url).origin === canonicalOrigin) await load(url, "a link in the page's description");
        }
    }

    // The skills index at the root, and the skill it points to.
    const indexUrl = `${canonicalOrigin}/.well-known/agent-skills/index.json`;
    const index = await loadJson(indexUrl, "the skills index");
    if (index) {
        const entry = (index.skills ?? []).find((skill) => skill.url === skillUrl);
        if (!entry) fail(indexUrl, "the skills index", `has no entry for ${skillUrl ?? "this site's skill"}`);
        else {
            const skill = await load(entry.url, "the skill the index lists", { type: TYPES.md });
            if (skill !== undefined) {
                const digest = `sha256:${createHash("sha256").update(skill).digest("hex")}`;
                if (entry.digest !== digest)
                    fail(indexUrl, "the skills index", `digest ${entry.digest} doesn't match the skill (${digest})`);
            }
        }
    }

    // poppy.json, when the host has one: it must name this host.
    const poppyUrl = `${canonicalOrigin}/.well-known/poppy.json`;
    const poppyResponse = await get(poppyUrl);
    if (poppyResponse.status !== 404) {
        const poppy = await loadJson(poppyUrl, "poppy.json");
        if (poppy) {
            if (!poppy.protocol_version) fail(poppyUrl, "poppy.json", "has no protocol_version");
            if (poppy.organization?.domain !== siteUrl.host) {
                fail(
                    poppyUrl,
                    "poppy.json",
                    `organization.domain is "${poppy.organization?.domain}", not "${siteUrl.host}"`
                );
            }
            if (!poppy.web && !poppy.agent && !poppy.apis)
                fail(poppyUrl, "poppy.json", "has none of web, agent or apis");
        }
    }

    return failures;
}

const argument = (name) => {
    const at = process.argv.indexOf(`--${name}`);
    return at >= 0 ? process.argv[at + 1] : undefined;
};

if (import.meta.url === `file://${process.argv[1]}`) {
    const site = argument("site") ?? "https://vehpus.github.io/singing-synthesis/";
    const failures = await checkDiscovery({ site, origin: argument("origin") });
    if (failures.length) {
        console.error(`The discovery trail for ${site} has ${failures.length} break(s):\n- ${failures.join("\n- ")}`);
        process.exit(1);
    }
    console.log(`The discovery trail for ${site} is whole.`);
}
