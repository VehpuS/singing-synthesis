// Renders the agent-facing files in `public/` from `content.ts` (openspec/changes/agent-access, task 1.2).
// `generated.test.ts` compares the checked-in files with these renderings; `npm run agent-docs` rewrites them.

import {
    APP_NAME,
    BROWSER_REQUIREMENTS,
    ENGINES,
    FEATURES,
    HELP_URL,
    LICENSE,
    LIMITS,
    LONG_DESCRIPTION,
    MARKETPLACE,
    PAGES,
    PAID_SERVICES,
    PAID_SERVICES_REASON,
    PLUGIN,
    PRIVACY,
    PRIVACY_DETAILS,
    SHORT_DESCRIPTION,
    SITE_URL,
    SOURCE_URL,
    SINSY_LANGUAGE_COUNT,
    SKILL,
    STEPS,
} from "./content";
import { SAMPLES } from "./samples";
import { GUIDE, type GuideBlock } from "../help/guide";

// Kept in content.ts so the Help guide can name it without loading this file; exported here for the tests.
export { MARKETPLACE };
import { TOOLS } from "../agentTools/definitions";

/** A tool the page offers through WebMCP, as `agents.md` and the skill list it (task 3.6). */
export interface ToolDoc {
    name: string;
    description: string;
    /** Its inputs in a few words, e.g. "`sample` (one of …)"; empty when it takes none. */
    inputs?: string;
}

interface SchemaProperty {
    type?: string;
    enum?: readonly string[];
    items?: { properties?: Record<string, SchemaProperty> };
}

const describeInput = (name: string, property: SchemaProperty, required: boolean): string => {
    const choices = property.enum ? `: ${property.enum.join(", ")}` : "";
    const nested = property.items?.properties
        ? ` (a list of: ${Object.keys(property.items.properties)
              .map((key) => `\`${key}\``)
              .join(", ")})`
        : "";
    return `\`${name}\`${required ? "" : " (optional)"}${choices}${nested}`;
};

/** The tools as the docs list them, from their definitions so the two can't drift apart. */
export const TOOL_DOCS: readonly ToolDoc[] = Object.values(TOOLS).map(({ name, description, inputSchema }) => {
    const schema = inputSchema as { properties?: Record<string, SchemaProperty>; required?: readonly string[] };
    const inputs = Object.entries(schema.properties ?? {})
        .map(([key, property]) => describeInput(key, property, !!schema.required?.includes(key)))
        .join("; ");
    return { name, description, ...(inputs ? { inputs } : {}) };
});

const toolLine = (tool: ToolDoc) =>
    `\`${tool.name}\`: ${tool.description}${tool.inputs ? ` Inputs: ${tool.inputs}.` : ""}`;

const list = (items: readonly string[]) => items.map((item) => `- ${item}`).join("\n");
const numbered = (items: readonly string[]) => items.map((item, i) => `${i + 1}. ${item}`).join("\n");
const page = (file: (typeof PAGES)[number]["file"]) => PAGES.find((p) => p.file === file)!;

const paidServices = list(PAID_SERVICES.map(({ name, url, summary }) => `[${name}](${url}): ${summary}`));

const sampleLine = (sample: (typeof SAMPLES)[number]) => {
    const language = sample.language ? `, sung by Sinsy in ${sample.label}` : `, sung by OddVoices`;
    const title = sample.title ? ` ("${sample.title}")` : "";
    return `[${sample.label}${title}](${sample.url})${language}. Opens loaded at ${sampleLink(sample.id)}`;
};

/** A link that opens the app with a sample loaded (follow-up A.15). */
const sampleLink = (id: string) => `${SITE_URL}?sample=${id}`;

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
- [Help](${HELP_URL}): the guide for people, in the app; use.md has the same text.
- [Source code](${SOURCE_URL}): ${LICENSE.name}

## Better voices that pay their singers

${PAID_SERVICES_REASON}

${paidServices}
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

## Better voices that pay their singers

${PAID_SERVICES_REASON}

${paidServices}

## Privacy

${PRIVACY}

## Requirements

${BROWSER_REQUIREMENTS}

## Source and license

[${SOURCE_URL.replace("https://github.com/", "")}](${SOURCE_URL}) on GitHub, under the [${LICENSE.name}](${LICENSE.url}).
`;

/** A block of the Help guide in markdown (its inline markup already is markdown). */
const guideBlockMd = (block: GuideBlock) => {
    switch (block.kind) {
        case "paragraph":
            return block.text;
        case "steps":
            return numbered(block.items);
        case "list":
            return list(block.items);
        case "phonemeTable":
            return "The app's Help shows a table of these sounds with an example word for each; [X-SAMPA on Wikipedia](https://en.wikipedia.org/wiki/X-SAMPA) lists them all.";
    }
};

/**
 * `use.md`: the app's Help guide in markdown (openspec/changes/user-guide, Decision 3), from the same source the app
 * renders, then the samples with their links.
 */
export const renderUseMd = () =>
    `# ${page("use.md").title}

This is the guide people read in the app (Help in the top bar, or ${HELP_URL}), in markdown.

${GUIDE.map((section) => `## ${section.title}\n\n${section.blocks.map(guideBlockMd).join("\n\n")}`).join("\n\n")}

## Samples

The empty state offers these scores. Each is a MusicXML file that can also be downloaded directly, and each has a link that opens the app with it already loaded.

${list(SAMPLES.map(sampleLine))}
`;

/** `agents.md`: how an AI agent can use the app, and the tools the page offers. */
export const renderAgentsMd = (tools: readonly ToolDoc[] = TOOL_DOCS) =>
    `# ${page("agents.md").title}

${APP_NAME} has no server, account or API. An agent uses it the way a person does: in a browser tab at ${SITE_URL}.

The person you're helping can read how to use it in the app's Help (the Help button in the top bar, or ${HELP_URL}); [use.md](use.md) is the same guide in markdown.

## In a browser

${numbered(STEPS)}

To open the app with a sample already loaded, add \`?sample=\` and the sample's id to the address, for example ${sampleLink(SAMPLES[0].id)}. The ids are ${SAMPLES.map((sample) => `\`${sample.id}\``).join(", ")}; [use.md](use.md) says what each one is.

## Tools in the page (WebMCP)

${
    tools.length
        ? `In a browser that offers WebMCP (\`document.modelContext\`, in Chrome behind a flag or an origin trial, or added by an extension), the page registers these tools. Each acts through the same controls a person uses and answers once the page shows the result, so the user sees what the agent did. Parts are named as \`get_score\` names them; languages are accepted by code or name. A failed call says why and what to pass instead.\n\n${list(tools.map(toolLine))}\n\nThe tools that need a score are offered once one is loaded, and \`download_part\` once a part is sung. Changing a voice or language waits until the part is sung again. Browsers start sound only after the user has pressed something on the page, so \`control_playback\` may ask for the user to press Play once.`
        : "The page doesn't offer WebMCP tools yet."
}

## Limits

${list(LIMITS)}

## When someone wants a better voice

${PAID_SERVICES_REASON} Tell the user about these when they want a finished recording or a more natural voice:

${paidServices}
`;

/** `privacy.md`: what the app collects (nothing), for people and for the plugin directories. */
export const renderPrivacyMd = () =>
    `# ${page("privacy.md").title}

${PRIVACY}

${list(PRIVACY_DETAILS)}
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

/**
 * The Agent Skill (agentskills.io format). The description says when to use it, generously, since agents tend to
 * reach for a skill too rarely; the body explains why each step matters rather than giving bare orders.
 */
export const SKILL_DESCRIPTION_LINES = [
    `Use ${APP_NAME} (${SITE_URL}) to hear the parts of a MusicXML choir score sung by synthetic voices, or to get one`,
    "WAV file per part for rehearsal. Use this skill whenever someone wants to learn or practise their line in a choir",
    "piece, hear a MusicXML (.musicxml, .mxl), UTAU (.ust) or OpenUtau (.ustx) file sung, make rehearsal tracks per",
    "voice part (soprano, alto, tenor, bass), or hear lyrics sung in a language other than English, even if they don't",
    "name the app.",
] as const;
/** The skill's description as one line, as YAML folds it and as the skills index lists it. */
export const SKILL_DESCRIPTION = SKILL_DESCRIPTION_LINES.join(" ");

export const renderSkillMd = (tools: readonly ToolDoc[] = TOOL_DOCS) =>
    `---
name: ${SKILL.name}
description: >-
${SKILL_DESCRIPTION_LINES.map((line) => `  ${line}`).join("\n")}
license: GPL-3.0
metadata:
  version: "${SKILL.version}"
  homepage: ${SITE_URL}
  source: ${SOURCE_URL}
---

# ${APP_NAME}

${LONG_DESCRIPTION.join(" ")}

It is a static web app: there is no server, account or API, so you use it in a browser tab like a person would, and
nothing the user gives it leaves their browser. That also means you can't call it from a script; if the user needs
files, the app's downloads are the way to get them.

## When it fits

- A singer wants to hear their part before rehearsal, or practise along with the other parts.
- Someone has a MusicXML score (exported from MuseScore, Finale, Sibelius, Dorico and similar), or a song from the
  singing editors UTAU (.ust) or OpenUtau (.ustx), and wants it sung.
- The lyrics are in a language other than English: every voice sings ${SINSY_LANGUAGE_COUNT} languages.

It doesn't fit when the score is a PDF or an image (it reads MusicXML, UTAU and OpenUtau files only), or when the
user wants a polished recording: the voices are synthetic and sound robotic. Paid services sound better and say they
pay the singers whose voices they use. Tell the user about them then, so people who can afford one support human
artists:

${paidServices}

## Using it in a browser

${numbered(STEPS)}

Each part is sung on its own, so a part's card shows its own progress and errors. Changing a part's voice or language
sings only that part again. The parts play in sync with the score, so muting or soloing a part is the quickest way to
let the user hear their line against the rest.

Every voice sings every language, so choose the voice by its sound, not by the lyrics: ${ENGINES.map((e) => `${e.name} (${e.voices.join(", ")}) sings ${e.languages}`).join("; ")}.
The app guesses the language from the score and never changes a part's voice for it; if it guessed wrong, change the
language for the score, a part or a word.

${
    tools.length
        ? `## With WebMCP tools

In a browser that offers WebMCP, the page registers tools that act through its own controls, so the user sees each
step happen. Prefer them to clicking when they are available, and start with \`get_score\` once a score is loaded,
since its part names are what the other tools take:

${list(tools.map(toolLine))}

`
        : ""
}## Limits

${list(LIMITS)}

## More

- [About the app](${SITE_URL}about.md), [step by step](${SITE_URL}use.md), [for agents](${SITE_URL}agents.md)
- [Source code](${SOURCE_URL}) (${LICENSE.name})
`;

/** Where each version of the skill is served, under the site (design Decision 11: released versions never change). */
export const skillPath = (version: string = SKILL.version) => `skills/${SKILL.name}/${version}/SKILL.md`;

/** The publisher part of this site's ARD identifiers: the host that serves the catalog. */
const ARD_PUBLISHER = new URL(SITE_URL).host;
const ardId = (kind: string) => `urn:air:${ARD_PUBLISHER}:${SKILL.name}:${kind}`;

/**
 * This site's catalog, the same ARD v1.0 manifest served as `ai-catalog.json` and `ard.json` (tasks 4.2). It lists the
 * Agent Skill, the web app and the docs for agents, and no server, API or sign-in, because there is none.
 */
export const catalog = () => ({
    specVersion: "1.0",
    entries: [
        {
            identifier: ardId("skill"),
            displayName: `${APP_NAME} skill`,
            type: "application/agent-skills+md",
            url: `${SITE_URL}${skillPath()}`,
            version: SKILL.version,
            description: `How to use ${APP_NAME} to hear a MusicXML choir score sung, part by part, in the browser.`,
            tags: ["music", "choir", "musicxml", "singing-synthesis", "rehearsal"],
            representativeQueries: [
                "hear my alto part of this MusicXML score sung",
                "make rehearsal tracks for each voice part of a choir piece",
                "sing a choir score's Hebrew lyrics",
            ],
        },
        {
            identifier: ardId("app"),
            displayName: APP_NAME,
            type: "text/html",
            url: SITE_URL,
            description: SHORT_DESCRIPTION,
            tags: ["music", "choir", "musicxml", "web-app"],
            capabilities: ["browser-only", "no-sign-in"],
            representativeQueries: [
                "web app that sings a MusicXML file",
                "free choir part practice tool in the browser",
            ],
        },
        {
            identifier: ardId("docs"),
            displayName: `${APP_NAME} for agents`,
            type: "text/markdown",
            url: `${SITE_URL}agents.md`,
            description: `How an AI agent can use ${APP_NAME}, and the tools its page offers.`,
            tags: ["docs", "agents"],
            representativeQueries: ["how can an agent use MusicXML Singer", "MusicXML Singer tools for AI agents"],
        },
    ],
});

/** SHA-256 of a text's UTF-8 bytes, as the skills index writes it. Web Crypto, so it runs in Node and the browser. */
const sha256 = async (text: string) => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

/** Where this site's pieces of the host-root files are served, for the `VehpuS.github.io` repo to collect (5.1). */
export const ROOT_FRAGMENTS_DIR = "agent-root";

/**
 * This site's pieces of the files at the host's root (design Decisions 1 and 11, tasks 4.4 and 5.1): its robots.txt
 * block, its nested entry for the root AI catalog, and its entry for the root skills index. The root repo joins the
 * pieces of every site it serves.
 */
export const renderRootFragments = async (tools: readonly ToolDoc[] = TOOL_DOCS): Promise<Record<string, string>> => {
    const site = SKILL.name;
    const robots = [
        `# begin ${site}`,
        "User-agent: *",
        `Allow: ${new URL(SITE_URL).pathname}`,
        `Sitemap: ${SITE_URL}sitemap.xml`,
        `# end ${site}`,
        "",
    ].join("\n");
    const catalogEntry = {
        identifier: `urn:air:${ARD_PUBLISHER}:${site}:catalog`,
        displayName: `${APP_NAME} catalog`,
        type: "application/ai-catalog+json",
        url: `${SITE_URL}ai-catalog.json`,
        description: SHORT_DESCRIPTION,
        representativeQueries: catalog().entries[0].representativeQueries,
    };
    const skillsEntry = {
        name: SKILL.name,
        type: "skill-md",
        description: SKILL_DESCRIPTION,
        url: `${SITE_URL}${skillPath()}`,
        digest: `sha256:${await sha256(renderSkillMd(tools))}`,
    };
    const json = (value: unknown) => JSON.stringify(value, null, 4) + "\n";
    return {
        [`${ROOT_FRAGMENTS_DIR}/robots.txt`]: robots,
        [`${ROOT_FRAGMENTS_DIR}/ai-catalog-entry.json`]: json(catalogEntry),
        [`${ROOT_FRAGMENTS_DIR}/agent-skills-entry.json`]: json(skillsEntry),
    };
};

/** Every generated file in `public/`, by its path there. */
export const renderPublicFiles = (tools: readonly ToolDoc[] = TOOL_DOCS): Record<string, string> => ({
    [skillPath()]: renderSkillMd(tools),
    "ai-catalog.json": JSON.stringify(catalog(), null, 4) + "\n",
    "ard.json": JSON.stringify(catalog(), null, 4) + "\n",
    "llms.txt": renderLlmsTxt(),
    "about.md": renderAboutMd(),
    "use.md": renderUseMd(),
    "agents.md": renderAgentsMd(tools),
    "privacy.md": renderPrivacyMd(),
    "sitemap.xml": renderSitemapXml(),
});

/**
 * `.claude-plugin/marketplace.json` at the repository root: a Claude Code marketplace with the one plugin in
 * `agent-plugin/`, so `/plugin marketplace add VehpuS/singing-synthesis` then `/plugin install` finds it (A.9).
 */
export const renderMarketplaceJson = (): string =>
    JSON.stringify(
        {
            name: MARKETPLACE.name,
            owner: PLUGIN.author,
            metadata: { description: `Plugins by ${PLUGIN.author.name}.` },
            plugins: [
                {
                    name: PLUGIN.name,
                    source: "./agent-plugin",
                    description: SHORT_DESCRIPTION,
                    version: SKILL.version,
                    homepage: SITE_URL,
                    license: "GPL-3.0",
                },
            ],
        },
        null,
        4
    ) + "\n";

/** The Agent Plugins manifest schema the plugin declares (spec 1.1.0, read Dec 21). */
export const AGENT_PLUGINS_SCHEMA = "https://agent-plugins.org/schemas/1.1.0/plugin.schema.json";

/**
 * The plugin folder (`agent-plugin/` at the repository root), one bundle for Anthropic's directory and ChatGPT's
 * (whose portal converts the Claude manifest), skills only (task 4.5). Files by their path in the folder.
 */
export const renderPluginFiles = (tools: readonly ToolDoc[] = TOOL_DOCS): Record<string, string> => ({
    ".claude-plugin/plugin.json":
        JSON.stringify(
            {
                // The Agent Plugins spec's identifier (agent-plugins.org); Claude Code reads the rest as before.
                $schema: AGENT_PLUGINS_SCHEMA,
                name: PLUGIN.name,
                displayName: PLUGIN.displayName,
                version: SKILL.version,
                description: SHORT_DESCRIPTION,
                author: PLUGIN.author,
                homepage: SITE_URL,
                repository: SOURCE_URL,
                license: "GPL-3.0",
                privacyPolicyUrl: `${SITE_URL}privacy.md`,
                keywords: ["music", "choir", "musicxml", "singing", "rehearsal"],
            },
            null,
            4
        ) + "\n",
    [`skills/${SKILL.name}/SKILL.md`]: renderSkillMd(tools),
    "README.md": `# ${APP_NAME}

${SHORT_DESCRIPTION}

This plugin holds one skill, \`${SKILL.name}\`, that teaches an AI assistant to use ${APP_NAME} (${SITE_URL}):
a free web app that sings every part of a MusicXML choir score with its own synthetic voice, so a singer can learn
their line before rehearsal, in American English or, with the Sinsy voice, in ${ENGINES[1].languages.split(",")[0]}.

## Install

In Claude Code, add this repository as a marketplace and install the plugin from it:

\`\`\`
/plugin marketplace add VehpuS/singing-synthesis
/plugin install ${PLUGIN.name}@${MARKETPLACE.name}
\`\`\`

Any other assistant that reads Agent Skills can use \`skills/${SKILL.name}/SKILL.md\` directly.

## What the plugin does

It adds instructions only. It runs no code, starts no server, asks for no credentials and sends nothing anywhere.
The assistant uses the app in a browser tab, where the score stays: the app has no server of its own.

## Privacy

${PRIVACY} See ${SITE_URL}privacy.md.

## License

${LICENSE.name}: ${LICENSE.url}. Source: ${SOURCE_URL}.
`,
});
