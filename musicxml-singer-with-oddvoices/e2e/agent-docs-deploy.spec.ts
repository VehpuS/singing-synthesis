import { expect, test } from "@playwright/test";

import { SERVED_AGENT_FILES } from "../src/agentDocs/servedFiles";

// Spec: agent-discovery, "Served from the deployed path" (openspec/changes/agent-access, task 6.1). Runs in the
// full-chromium-base-path project, on a build served under /singing-synthesis/ as on GitHub Pages; the deploy workflow
// runs it on its own Pages build (`--grep @deploy`) before uploading it.

/** The content types a file may be served with, by its extension. */
const TYPES: Record<string, RegExp> = {
    txt: /^text\/plain/,
    md: /^text\/(markdown|plain)/,
    xml: /^(application|text)\/xml/,
    json: /^application\/json/,
};

test("every agent-facing file is served under the base path with a fitting content type @full @deploy", async ({
    request,
}) => {
    for (const file of SERVED_AGENT_FILES) {
        const response = await request.get(file);
        expect(response.status(), file).toBe(200);
        const text = await response.text();
        const type = TYPES[file.split(".").pop()!];
        expect(response.headers()["content-type"], file).toMatch(type);
        if (file.endsWith(".json")) expect(() => JSON.parse(text), file).not.toThrow();
    }
});

test("the page carries the description and the JSON-LD without running the app @full @deploy", async ({ request }) => {
    const html = await (await request.get("./")).text();
    expect(html).toContain('<main class="agent-docs"><h1>MusicXML Singer</h1>');
    const jsonLd = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    expect(jsonLd, "JSON-LD").toBeTruthy();
    expect(JSON.parse(jsonLd!)["@type"]).toBe("WebApplication");
    for (const rel of ["sitemap", "describedby", "ai-catalog"]) expect(html).toContain(`<link rel="${rel}"`);
});
