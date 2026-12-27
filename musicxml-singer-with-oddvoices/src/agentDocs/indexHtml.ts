// What index.html carries for readers that don't run the app (openspec/changes/agent-access, design Decision 2 and
// tasks 2.1, 2.2): a plain-HTML description inside #root, which React replaces when it starts, and in <head> the
// JSON-LD, the robots policy and links to the sitemap, llms.txt and the markdown pages. The Vite plugin
// `agentDocsHtml` (vite.config.ts) inserts them in dev and build.

import { colors, fontFamily, minTarget, spacingUnit } from "../theme/tokens";
import {
    AGENT_POINTERS,
    APP_NAME,
    BROWSER_REQUIREMENTS,
    FEATURES,
    LICENSE,
    LONG_DESCRIPTION,
    PAGES,
    PAID_SERVICES,
    PAID_SERVICES_REASON,
    PRIVACY,
    SHORT_DESCRIPTION,
    SITE_URL,
    SOURCE_URL,
    MARKETPLACE,
    PLUGIN,
    STEPS,
} from "./content";

const escapeHtml = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const items = (list: readonly string[]) => list.map((item) => `<li>${escapeHtml(item)}</li>`).join("");

/** The description inside #root. Links are relative to the page, so they work under any base path. */
export const renderDescriptionHtml = () =>
    [
        `<main class="agent-docs">`,
        `<h1>${escapeHtml(APP_NAME)}</h1>`,
        `<p>${escapeHtml(SHORT_DESCRIPTION)}</p>`,
        `<p class="agent-docs-status agent-docs-loading">The app is loading.</p>`,
        `<noscript><p class="agent-docs-status">The app needs JavaScript. The pages listed below describe it.</p></noscript>`,
        ...LONG_DESCRIPTION.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
        `<h2>Features</h2><ul>${items(FEATURES)}</ul>`,
        `<h2>How to use it</h2><ol>${items(STEPS)}</ol>`,
        `<p><a href="./#help">Help</a> in the app explains each step; <a href="use.md">use.md</a> is the same guide in plain text.</p>`,
        `<h2>Privacy</h2><p>${escapeHtml(PRIVACY)}</p>`,
        `<h2>Better voices that pay their singers</h2><p>${escapeHtml(PAID_SERVICES_REASON)}</p>`,
        `<ul>${PAID_SERVICES.map(
            ({ name, url, summary }) => `<li><a href="${url}">${escapeHtml(name)}</a>: ${escapeHtml(summary)}</li>`
        ).join("")}</ul>`,
        // For agents that read this without running the app (openspec/changes/user-guide, Decision 6).
        `<h2>Using it with an AI agent</h2>`,
        `<p>An AI assistant can use the app in a browser tab, as a person does. In Claude Code, add the plugin with ` +
            `<code>/plugin marketplace add VehpuS/singing-synthesis</code> and ` +
            `<code>/plugin install ${escapeHtml(PLUGIN.name)}@${escapeHtml(MARKETPLACE.name)}</code>.</p>`,
        `<ul>`,
        ...AGENT_POINTERS.map(
            (pointer) =>
                `<li><a href="${pointer.href}">${escapeHtml(pointer.text)}</a>: ${escapeHtml(pointer.summary)}</li>`
        ),
        `</ul>`,
        `<h2>Requirements</h2><p>${escapeHtml(BROWSER_REQUIREMENTS)}</p>`,
        `<h2>More</h2><ul>`,
        ...PAGES.map((page) => `<li><a href="${page.file}">${escapeHtml(page.title)}</a></li>`),
        `<li><a href="llms.txt">llms.txt, a summary for AI agents</a></li>`,
        `<li><a href="${SOURCE_URL}">Source code on GitHub</a>, under the <a href="${LICENSE.url}">${escapeHtml(LICENSE.name)}</a></li>`,
        `</ul>`,
        `</main>`,
    ].join("");

/** schema.org WebApplication, for search engines and agents that read structured data. */
export const structuredData = () => ({
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: APP_NAME,
    description: SHORT_DESCRIPTION,
    url: SITE_URL,
    image: `${SITE_URL}og-image.png`,
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Any",
    browserRequirements: BROWSER_REQUIREMENTS,
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    featureList: FEATURES,
    inLanguage: "en",
    license: LICENSE.url,
    isBasedOn: {
        "@type": "SoftwareSourceCode",
        codeRepository: SOURCE_URL,
        license: LICENSE.url,
    },
    softwareHelp: { "@type": "CreativeWork", url: `${SITE_URL}use.md` },
});

/** The description's styles, from the design tokens so they follow both colour schemes. */
const descriptionCss = () => {
    const scheme = (name: "light" | "dark") =>
        `#root > .agent-docs { color: ${colors[name].text}; } ` +
        `#root > .agent-docs a { color: ${colors[name].accent}; } ` +
        `#root > .agent-docs .agent-docs-status { color: ${colors[name].textSecondary}; }`;
    return [
        `#root > .agent-docs { box-sizing: border-box; max-width: 40rem; margin: 0 auto; ` +
            `padding: max(${2 * spacingUnit}px, env(safe-area-inset-top)) max(${2 * spacingUnit}px, env(safe-area-inset-right)) ` +
            `max(${2 * spacingUnit}px, env(safe-area-inset-bottom)) max(${2 * spacingUnit}px, env(safe-area-inset-left)); ` +
            `font: 1rem/1.5 ${fontFamily}; overflow-wrap: anywhere; }`,
        `#root > .agent-docs h1 { font-size: 1.5rem; margin: 0 0 ${spacingUnit}px; }`,
        `#root > .agent-docs h2 { font-size: 1.125rem; margin: ${3 * spacingUnit}px 0 ${spacingUnit}px; }`,
        `#root > .agent-docs li > a { display: inline-flex; align-items: center; min-height: ${minTarget}px; }`,
        scheme("light"),
        `@media (prefers-color-scheme: dark) { ${scheme("dark")} }`,
    ].join("\n");
};

/** The tags added to <head>. */
export const renderHeadHtml = () =>
    [
        `<meta name="robots" content="index, follow" />`,
        `<link rel="sitemap" type="application/xml" href="sitemap.xml" />`,
        `<link rel="describedby" type="text/plain" href="llms.txt" />`,
        `<link rel="help" type="text/markdown" href="use.md" />`,
        `<link rel="ai-catalog" type="application/json" href="ai-catalog.json" />`,
        ...PAGES.map(
            (page) =>
                `<link rel="alternate" type="text/markdown" href="${page.file}" title="${escapeHtml(page.title)}" />`
        ),
        // "<" is escaped so no text in the data can close the script element.
        `<script type="application/ld+json">${JSON.stringify(structuredData()).replace(/</g, "\\u003c")}</script>`,
        `<style>\n${descriptionCss()}\n</style>`,
        // Without JavaScript the app never loads, so the "loading" line gives way to the <noscript> one.
        `<noscript><style>#root .agent-docs-loading { display: none; }</style></noscript>`,
    ].join("\n    ");

/** Puts the description in the empty #root and the tags at the end of <head>. */
export const transformIndexHtml = (html: string) => {
    const root = '<div id="root"></div>';
    if (!html.includes(root) || !html.includes("</head>")) {
        throw new Error("index.html no longer has an empty #root and a </head>; update src/agentDocs/indexHtml.ts");
    }
    return html
        .replace("</head>", `  ${renderHeadHtml()}\n  </head>`)
        .replace(root, `<div id="root">${renderDescriptionHtml()}</div>`);
};
