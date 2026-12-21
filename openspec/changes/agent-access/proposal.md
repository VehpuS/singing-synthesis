# Proposal: Agent access without a backend

## Why

The user asked (Dec 20): "I'm learning about making apps work better with AI agents and came across this list of discoverability protocols for agents. Let's create an openspec to plan adding agentic access support for the app (without adding a backend)."

The list is a slide, "How agents find you", that sorts the agent-friendly stack into rows: Find me (ai-catalog.json and ard.json, crawler policy in robots.txt, the MCP Registry, storefronts, poppy.json), Read me (server-rendered HTML, structured data, markdown pages, llms.txt), Use me (MCP server, OpenAPI, CLI and skills, WebMCP, NLWeb and A2A), Trust me, Pay me, Show me (MCP Apps and other host-drawn UI) and Fix it (`npx ax audit`, a readiness skill, a CI gate).

Today an agent that reaches the app gets almost nothing:

- The deployed page is an empty `<div id="root">` until JavaScript runs. A crawler or fetch tool that doesn't run scripts reads only the `<title>`, the description and the Open Graph tags.
- There is no robots.txt, sitemap, llms.txt, structured data or markdown description of what the app does.
- An agent driving a browser can operate the app only by clicking through MUI menus by their labels. Loading a score, choosing a voice or a language, muting a part, playing and downloading audio have no structured entry points.

The app is a static Vite build on GitHub Pages and stays one: everything below is a file in the build or JavaScript in the page.

## What Changes

**Read me: content an agent can read without running the app**

- A build step writes a plain-HTML description of the app into `index.html` (what it does, the engines and languages, how to use it, the samples, privacy: nothing leaves the browser), inside `#root` so React replaces it on start. A crawler that runs no JavaScript reads it; people see it only while the app loads, or if JavaScript is off or fails, so it is styled as a plain loading page (design, Decision 2).
- schema.org `WebApplication` JSON-LD in `index.html` (name, description, URL, free, browser requirements, license, source code, features).
- `llms.txt` at the site's root path with a short summary and links to markdown pages: `about.md` (what the app does and its limits), `use.md` (step by step, the formats it reads, the voices and languages), `agents.md` (the in-page tools and how to reach them). They are generated from the same source as the HTML description so the three can't drift apart.
- `sitemap.xml` listing the page and the markdown files.

**Find me: discovery files**

- A `robots` meta tag and the sitemap under the app's path now. robots.txt, `/.well-known/ai-catalog.json` and `/.well-known/ard.json` only count at the root of the host (`vehpus.github.io/`), not under `/singing-synthesis/`, so they go in a user-site repo, `VehpuS/VehpuS.github.io`, that the user will create (chosen Dec 20). Each site keeps its own rules there: robots.txt gets one block of path rules per site, and the root catalog lists each site's own catalog, which this site serves under its path (design, Decision 1).
- The catalog lists what the app offers agents: the web app, its in-page tools, the markdown docs and an Agent Skill (below), with no MCP server.
- An Agent Skill, `singing-synthesis`, telling a coding or browsing agent how to use the app (open it, load a score, pick Sinsy and a language, get WAVs out) and what it can't do. A publishing workflow releases it three ways (the user asked for this, Dec 20): as a folder in the repo (`skills/singing-synthesis/`) to copy, through `npx skills add VehpuS/singing-synthesis`, and from a URL listed in the host's `/.well-known/agent-skills/index.json` with its digest. Each version is served at its own path so the index's digest never goes stale (design, Decision 11).

**Find me in agent stores, and poppy.json**

- The skill, packaged as a skills-only plugin, ready to list in Anthropic's directory and ChatGPT's (both list plugins without a server), with a short privacy page that ChatGPT requires. Submitting is the user's step (design, Decision 13).
- A website-only `poppy.json` at the host root telling personal agents they may browse the sites signed out (design, Decision 14).

**Use me: tools in the page (WebMCP)**

- When the browser offers WebMCP (`document.modelContext`), the app registers tools that do what the UI does, through the same state, so the screen always shows what the agent did: list and load the samples, load MusicXML text, describe the loaded score and each part's state, set a part's voice and lyrics language, mute, solo and set volume, play, pause, seek and stop, and download a part's WAV.
- Tools are registered only while they make sense (score tools only when a score is loaded), are marked read-only where they only read, and mark text read from a score (its title and part names) as untrusted content.
- Where WebMCP is missing, nothing changes.

**Fix it: checks**

- Unit tests for the generated files (they parse, links resolve inside the build, the HTML, markdown and JSON-LD say the same things) and for every tool against a fake `document.modelContext`.
- Fast-lane Playwright scenarios: the page without JavaScript shows the description; tools injected through a stub `modelContext` load a sample, switch a part to Sinsy and play, and the UI shows each step.
- A deploy-gate scenario checks the files are served under `/singing-synthesis/` with the right content types.

Out of scope:

- Anything that needs a server of ours: a remote MCP server, OpenAPI, NLWeb, A2A, MCP Apps, a connector listing in an agent store, and content negotiation (`Accept: text/markdown`) on the same URL.
- Trust me and Pay me (Web Bot Auth, auth.md, OAuth and CIMD, Poppy's sign-in, TAP, x402, MPP, UCP, ACP, AP2): the app has no accounts, no customers and nothing to sell.
- A local MCP server or CLI that runs the engines in Node (`npx`), and listing it in the MCP Registry. It needs no backend and the Sinsy engine already has a Node build, but it is a product of its own with an npm package to publish; follow-up A.1.
- A WebMCP origin trial token (design, Decision 4).
- Using `npx ax audit` as a CI gate: it scores on ora's hosted service, so CI would depend on a third party's uptime and rate limit. A manual run is task 6.2.
- Loading a score from a URL through a tool (follow-up A.2).

Design skills consulted:

- `modern-web-guidance` (its `guides/webmcp/` pages): WebMCP is client-side only, tools only (no resources or prompts), feature-detect `document.modelContext`, React apps register tools with the `use-webmcp-tool` hook rather than calling `registerTool` from components, tools must return after the UI has updated, use `AbortSignal` to unregister, return errors the agent can read (with `use-webmcp-tool`, a thrown `Error` becomes an `isError` result), mark read-only and untrusted-content tools. These shape Decisions 5 to 7.
- Standard skills to set the protocols up (the user asked for this, Dec 20; design, Decision 12): `modern-web-guidance` for WebMCP and the HTML, the WebMCP Tools skills from Google Chrome Labs to design, audit and evaluate the tools (with their `webmcp-evals` CLI and polyfill), Anthropic's `skill-creator` for the app's own skill, and ora's `agent-ready-website` as a check on the discovery files.
- `laws-of-ux` and `ui-consistency`: the agent's actions must show in the same controls a person uses (visibility of system status); no separate "agent mode" screen.
- `design-audit`: the pre-JavaScript description is what people see while the app loads, so it must read as a calm loading page in both colour schemes, not as a flash of unstyled text.

## Capabilities

### New Capabilities

- `agent-discovery`: what an agent or crawler can read about the app without running it (HTML description, structured data, llms.txt and markdown pages, sitemap, robots policy, agent catalog, Agent Skill) and where each file is served.
- `agent-tools`: the tools the page offers through WebMCP, what each does, when each is offered, and how the UI reflects their use.

### Modified Capabilities

None. The UI is unchanged for people.

## Impact

- Build: a script (`scripts/agent-docs/`) generates the HTML description, the markdown pages, llms.txt, the sitemap, the catalog files and `SKILL.md` from one source file (`src/agentDocs/content.ts`), and the languages list from `languages.json`. It runs before `vite build`; its output is checked in under `public/` so `npm run dev` serves it too, and a unit test fails when the checked-in files are stale.
- Code: `src/agentTools/` (tool definitions over `useSinger`, the part state, `usePartMix` and `usePlayback`), registered once in `App`.
- Dependency: `use-webmcp-tool` (React hook for WebMCP), if the user agrees (design, Decision 5).
- Workflows: `publish-agent-skill.yml` (version, tag and release the skill, write this site's skills index entry); a discovery check after each deploy and daily (Decision 10).
- Deploy: no change to the Pages workflow; the deploy gate gains `@deploy` scenarios for the new files. A `VehpuS/VehpuS.github.io` repo, created by the user, for the root robots.txt and catalog (Decision 1).
- Size: the HTML description adds a few KB to `index.html`; the tools a few KB of JavaScript.
