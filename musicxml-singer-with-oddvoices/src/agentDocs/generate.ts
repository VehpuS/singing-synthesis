// Renders the agent-facing files in `public/` from `content.ts` (openspec/changes/agent-access, task 1.2).
// `generated.test.ts` compares the checked-in files with these renderings; `npm run agent-docs` rewrites them.

import {
    APP_NAME,
    BROWSER_REQUIREMENTS,
    ENGINES,
    FEATURES,
    LICENSE,
    LIMITS,
    LONG_DESCRIPTION,
    PAGES,
    PRIVACY,
    SHORT_DESCRIPTION,
    SITE_URL,
    SOURCE_URL,
    STEPS,
} from "./content";
import { SAMPLES } from "./samples";

/** A tool the page offers through WebMCP, as `agents.md` lists it (filled in by the tools, tasks 3.x). */
export interface ToolDoc {
    name: string;
    description: string;
}

const list = (items: readonly string[]) => items.map((item) => `- ${item}`).join("\n");
const numbered = (items: readonly string[]) => items.map((item, i) => `${i + 1}. ${item}`).join("\n");
const page = (file: (typeof PAGES)[number]["file"]) => PAGES.find((p) => p.file === file)!;

const sampleLine = (sample: (typeof SAMPLES)[number]) => {
    const language = sample.language ? `, sung by Sinsy in ${sample.label}` : `, sung by OddVoices`;
    const title = sample.title ? ` ("${sample.title}")` : "";
    return `[${sample.label}${title}](${sample.url})${language}`;
};

/** `llms.txt` at the site's root path (llmstxt.org, v2.1). */
export const renderLlmsTxt = () =>
    `# ${APP_NAME}

> ${SHORT_DESCRIPTION} ${LONG_DESCRIPTION[1]}

Base URL: ${SITE_URL}

${LONG_DESCRIPTION[0]} ${LONG_DESCRIPTION[2]}

## Docs

${PAGES.map((p) => `- [${p.title}](${p.file}): ${p.summary}`).join("\n")}

## App

- [${APP_NAME}](${SITE_URL}): the app itself. It needs JavaScript; the pages above describe it in plain text.
- [Source code](${SOURCE_URL}): ${LICENSE.name}
`;

/** `about.md`: what the app does, its engines and its limits. */
export const renderAboutMd = () =>
    `# ${page("about.md").title}

${SHORT_DESCRIPTION}

${LONG_DESCRIPTION.join("\n\n")}

## Features

${list(FEATURES)}

## Engines

${list(ENGINES.map((e) => `[${e.name}](${e.url}): ${e.languages}; ${e.sound}. Voice control values: ${e.voices.join(", ")}.`))}

## Limits

${list(LIMITS)}

## Privacy

${PRIVACY}

## Requirements

${BROWSER_REQUIREMENTS}

## Source and license

[${SOURCE_URL.replace("https://github.com/", "")}](${SOURCE_URL}) on GitHub, under the [${LICENSE.name}](${LICENSE.url}).
`;

/** `use.md`: how to use the app, step by step, and the samples it offers. */
export const renderUseMd = () =>
    `# ${page("use.md").title}

## Steps

${numbered(STEPS)}

## Samples

The empty state offers these scores. Each is a MusicXML file that can also be downloaded directly.

${list(SAMPLES.map(sampleLine))}

## Voices and languages

${list(ENGINES.map((e) => `${e.name} (${e.voices.join(", ")}): ${e.languages}.`))}

## What it reads

${LIMITS[1]}
`;

/** `agents.md`: how an AI agent can use the app, and the tools the page offers. */
export const renderAgentsMd = (tools: readonly ToolDoc[] = []) =>
    `# ${page("agents.md").title}

${APP_NAME} has no server, account or API. An agent uses it the way a person does: in a browser tab at ${SITE_URL}.

## In a browser

${numbered(STEPS)}

## Tools in the page (WebMCP)

${
    tools.length
        ? `In a browser that offers WebMCP, the page registers these tools. Each acts through the same controls a person uses, so the page shows what the agent did.\n\n${list(tools.map((t) => `\`${t.name}\`: ${t.description}`))}`
        : "The page doesn't offer WebMCP tools yet."
}

## Limits

${list(LIMITS)}
`;

/** `sitemap.xml`: the page and the markdown pages. */
export const renderSitemapXml = () => {
    const urls = [SITE_URL, ...PAGES.map((p) => `${SITE_URL}${p.file}`)];
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${url}</loc></url>`).join("\n")}
</urlset>
`;
};

/** Every generated file in `public/`, by its path there. */
export const renderPublicFiles = (tools: readonly ToolDoc[] = []): Record<string, string> => ({
    "llms.txt": renderLlmsTxt(),
    "about.md": renderAboutMd(),
    "use.md": renderUseMd(),
    "agents.md": renderAgentsMd(tools),
    "sitemap.xml": renderSitemapXml(),
});
