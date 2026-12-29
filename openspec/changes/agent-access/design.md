# Design: Agent access without a backend

## Context

The app is a Vite + React SPA deployed by `deploy-musicxml-singer-with-oddvoices.yml` to GitHub Pages at `https://vehpus.github.io/singing-synthesis/` (`vite build --base /singing-synthesis/`). `index.html` carries a title, a description and Open Graph tags; `#root` is empty until `src/main.tsx` runs. Files in `public/` are copied to the site's root path (`/singing-synthesis/…`). The Pages workflow uploads the build with `actions/upload-pages-artifact`, so Jekyll never runs and dot-folders such as `.well-known/` are served as they are.

The app's state lives in `useSinger` (`src/components/App/useSinger.ts`: `loadScore`, the parts and their voice, language and audio), `usePartMix` (mute, solo, volume) and `usePlayback` (the shared `PlaybackEngine`). The samples are listed in `src/samples/index.ts`, the Sinsy languages in `src/sinsy/languages.json`.

## The slide's rows, checked against the web (Dec 20, 2026)

Status: **established** (a standard or long-settled convention, read by major crawlers), **early** (a draft or preview with real implementations, still changing), **speculative** (one vendor's or a new consortium's proposal, few readers yet). "Static fit" says whether a GitHub Pages site can do it with no server of ours.

| Row | Item | Status | Static fit | In this change |
|---|---|---|---|---|
| Find me | robots.txt (crawler policy by bot) | established (RFC 9309) | yes, but only at the host root | yes, in a `VehpuS.github.io` repo with a section per site (Decision 1) |
| Find me | ai-catalog.json, ard.json (Agentic Resource Discovery, Google, Microsoft and Hugging Face) | early (published 2026; ARD's contact protocol is an Internet-Draft) | yes, but `/.well-known/` is at the host root | yes: this site's own catalog under its path, listed from a root catalog in `VehpuS.github.io` (Decision 1) |
| Find me | MCP Registry | early (preview, data resets possible) | only for a published package (npm, PyPI, OCI, MCPB) or a remote server | no; follow-up A.1 |
| Find me | Storefronts (ChatGPT, Claude, Meta Muse) | established | yes for Claude and ChatGPT: both directories list skills-only plugins, with no server (rechecked Dec 20); Meta Muse not checked | yes, a skills-only plugin (Decision 13) |
| Find me | poppy.json (Personal Agent Protocol 1.0, Sierra, Nov 2026) | speculative | yes: 1.0 accepts a website-only file (no `auth`), and agents then browse the site signed out (rechecked Dec 20) | yes, at the host root (Decision 14) |
| Read me | Server-rendered HTML | established | as a build-time HTML description (Decision 2) | yes |
| Read me | Structured data (schema.org JSON-LD) | established | yes | yes |
| Read me | Markdown pages | established practice | yes, as `.md` files (no content negotiation) | yes |
| Read me | llms.txt | widely copied convention, rarely read (Ahrefs, June 2026: 97% of llms.txt files got no requests in a month) | yes | yes, it is cheap |
| Use me | WebMCP (tools in the page) | early: W3C community group draft; Chrome origin trial from Chrome 149, API renamed and reshaped almost every release (`navigator.modelContext` removed in 152 for `document.modelContext`) | yes, it is client-side by design | yes (Decisions 4 to 7) |
| Use me | CLI and skills | established (Agent Skills); skill discovery at `/.well-known/agent-skills/` early (draft 0.2.0) | a `SKILL.md` file and its index, yes; a CLI needs a package | skill yes, published three ways (Decision 11); CLI follow-up A.1 |
| Use me | MCP server | established | only a local one (stdio, on the user's machine) | follow-up A.1 |
| Use me | OpenAPI, NLWeb, A2A | established (OpenAPI), early (NLWeb, A2A) | no: they describe or are HTTP endpoints | no |
| Trust me | Web Bot Auth, auth.md, OAuth and CIMD, Poppy sign-in, TAP | early or speculative | no: about signing in and identifying bots to a server | no |
| Pay me | x402, MPP, UCP, ACP, AP2 | early or speculative | no: nothing is sold | no |
| Show me | MCP Apps, plugin extensions, Intelligent UI, A2UI, AG-UI | early | no: drawn by an agent host from an MCP server or agent backend | no |
| Fix it | `npx ax audit` (ora) | speculative (one vendor's score) | runs on ora's hosted service, rate-limited, MIT CLI | manual run (task 6.2), then report-only CI jobs, never a gate (A.14, the user's ask of Dec 21) |
| Fix it | Readiness skill, CI gate | n/a | a local test suite instead | yes, as our own tests |

Trust me, Pay me and Show me were not researched past what decides scope: each needs accounts, payments or an MCP server.

## Decisions

### Decision 1: Where root-only files go (chosen Dec 20: A and B, with rules per site)

robots.txt is read only at `https://host/robots.txt` (RFC 9309), and well-known URIs only at `https://host/.well-known/…` (RFC 8615). The app is served at `vehpus.github.io/singing-synthesis/`, so `robots.txt`, `ai-catalog.json` and `ard.json` placed in this build would be ignored. llms.txt, the sitemap, the markdown pages, the JSON-LD and WebMCP all work under the subpath.

Options:

- **A. Subpath only.** Ship everything that works under `/singing-synthesis/`; use a `robots` meta tag and a `<link rel="sitemap">`; publish no catalog. No setup; crawlers fall back to their defaults for the host.
- **B. A user-site repo, `VehpuS/VehpuS.github.io`.** It serves `vehpus.github.io/` itself, so it can hold robots.txt and `/.well-known/ai-catalog.json` and `ard.json` that point into `/singing-synthesis/`. Free and still static. But it is one host for all of the user's project sites, so its robots.txt and catalog speak for all of them, and it is a second repo to keep in step.
- **C. A custom domain for the app** (for example `sing.example`). Every file lives in this repo's `public/`. Costs a domain and DNS setup, and changes the site's address (Open Graph tags, links, the `--base` path).

The user chose (Dec 20): "Path + the vehpus.github.io repo if we can create scoped notes per specific site". Both files can be scoped per site, so the root repo holds a thin layer and each site keeps its own rules:

- **robots.txt** rules match path prefixes (RFC 9309), so each site's block holds only `Allow` and `Disallow` lines under its own path (`/singing-synthesis/`) and its own `Sitemap:` line (a file may list several). Groups naming the same crawler in different blocks are merged into one (RFC 9309, section 2.2.1), so each block can carry its own groups. One limit: once any block names a crawler (say `GPTBot`), that crawler ignores every `User-agent: *` group, so a site whose `*` rules should also bind that crawler must repeat them under its name. A generated check (task 5.2) flags this. The root file is the blocks joined, each between `# begin <site>` and `# end <site>` comment lines, and each site's block is generated in its own repo.
- **The catalog** can nest: an AI Catalog entry of type `application/ai-catalog+json` points to another catalog. So this site serves its own `ai-catalog.json` (and `ard.json`) under `/singing-synthesis/`, linked from its page with `<link rel="ai-catalog">`, and the root `/.well-known/ai-catalog.json` lists one nested entry per site. A site's resources and wording live only in its own repo. Whether ARD indexers follow nested catalogs and `<link rel>` pointers as readily as the well-known file isn't documented yet; the root entry covers that case.
- The user created `VehpuS/VehpuS.github.io` on Dec 20. GitHub Pages serves a free user site only from a public repo, and it then answers for `vehpus.github.io/` itself (a 404 page there covers paths no project site serves). Task 5.2 adds the files there in a pull request.

Everything in tasks 1 to 4 works under the subpath alone (option A), so the work doesn't wait on the root repo.

### Decision 2: A visible HTML description in `#root`, generated at build

A crawler that runs no JavaScript needs the app's text in the HTML. Options:

- **Prerender the whole app** (SSG). OSMD, the audio engine and the workers don't render in Node, and the app's first screen is an empty state anyway. Lost on cost.
- **`<noscript>` only.** Many fetchers and LLM tools drop `<noscript>`; and a page that loads JavaScript but then fails would still be blank.
- **Hidden text** (CSS-hidden for people, visible to bots). Reads as cloaking to search engines and gives assistive technology a different page.
- **Chosen: a short, real page inside `#root`**: an `h1`, two paragraphs on what the app does, a list of features (engines, languages with counts from `languages.json`, multitrack playback, WAV and JSON downloads), "how to use it" steps, privacy (nothing is uploaded), links to the markdown pages, the source and the license. React's `createRoot` replaces it on start, so people see it only while the module loads (a moment on a good connection, longer on a slow phone) or when JavaScript is off or fails. It is styled by the existing inline `<style>` in `index.html` with token colours (both schemes), system font, `max-width: 40rem`, 16 px base text, so it reads as a quiet loading page. A Vite plugin (`transformIndexHtml`) inserts it in dev and build, so `index.html` stays readable.

Viewports: the description is a single column that wraps at phone portrait (390 × 844) and phone landscape (844 × 390) with the safe-area padding the app already uses, and is centred at desktop (1440 × 900). It must pass axe (contrast, landmarks, one `h1`) in both schemes, and its links get 44 px targets.

### Decision 3: One source for every agent-facing text

The HTML description, `about.md`, `use.md`, `agents.md`, `llms.txt`, the JSON-LD, the catalog files and `SKILL.md` say overlapping things. Hand-written copies drift. `src/agentDocs/content.ts` holds the facts once (name, one-line and long description, features, steps, limits, links, tool list taken from the tool definitions in `src/agentTools/`), and `scripts/agent-docs/generate.mjs` writes the files.

- The public files are written into `public/` and checked in, so `npm run dev` serves them and reviewers see them in diffs. A unit test regenerates them in memory and fails if the checked-in copies differ (like the uscore fixtures in `language-demo-samples`).
- Alternatives: generate only in `vite build` (dev and the fast lane wouldn't have them, and diffs wouldn't show them); write each by hand (drift).
- Absolute URLs (`https://vehpus.github.io/singing-synthesis/…`) come from one constant, so Decision 1's option C changes one line.

### Decision 4: No WebMCP origin trial token yet (the user's choice)

Without a token, `document.modelContext` exists only in Chrome with `chrome://flags/#enable-webmcp-testing` (and in agents or extensions that provide it). With one, it exists for every visitor on Chrome 149 and later during the trial. Registering needs a Google account and ties the site to a trial that ends; the API changed in nearly every Chrome release from 147 to 160 (`provideContext` removed, `navigator.modelContext` removed, `registerTool` now returns a promise, `executeTool` takes an object, new annotations).

Recommendation: build and test the tools now behind feature detection, and add the token (one `<meta http-equiv="origin-trial">` line) once the user wants visitors' Chrome agents to see them, ideally after Chrome 160 reaches Stable (scheduled for January 5, 2027). Follow-up A.3.

### Decision 5: Register tools with `use-webmcp-tool` (new dependency, the user's yes)

The repo's `modern-web-guidance` skill says React apps must register WebMCP tools with the `useWebMCP` hook from `use-webmcp-tool`, not by calling `registerTool` from components: the hook handles feature detection, `AbortSignal` clean-up and the `enabled` flag. Alternative: a small hook of our own over `document.modelContext` (no dependency, but the skill forbids it and we would track the API's churn ourselves). Installing the package needs the user's yes at task 3.1; if they say no, the fallback is our own hook in `src/agentTools/useAgentTool.ts`, with the same tests.

### Decision 6: The tools (revised Dec 21 with the WebMCP Tools design skill, task 3.0)

Each tool calls the same callbacks the UI calls, and resolves only after React has applied the change, so the screen and the agent agree. A failed call throws an `Error`; `use-webmcp-tool` turns it into an `isError` result whose text the agent reads, which is how that hook reports errors (a returned `{ error }` object would read as success). A part is named as `get_score` names it (the label the page shows, unique within the score), by its name in the score when no other part shares it, or by its number from 1.

| Tool | Input | Effect and result | Annotations | Offered |
|---|---|---|---|---|
| `load_sample` | `sample` (enum of sample ids; the parameter's description says which is the choir piece) | loads it as the empty state does, replacing any score; returns the score summary below once the parts are listed. Refuses to replace lyrics the user edited until the agent, having asked, passes `discard_edits` | | always |
| `load_musicxml` | `file_name`, `musicxml` (uncompressed MusicXML text, up to 5 MB; uploads have no limit today, but a tool argument that large is already unusual) | loads it as an upload does; returns the score summary, or throws the upload's error text; `discard_edits` as for `load_sample` | untrusted content (part names come from the score) | always |
| `get_score` | none | the score summary: the score's lyrics language (code, name, guessed or not), each part (its unique name, voice, own lyrics language if any, status generating, ready or failed with the error, muted, solo, volume), playback state, position and length. Has an `outputSchema`, because agents chain its part names into the other tools | read-only, untrusted content | a score is loaded |
| `update_parts` | `parts`: a list of { `part`, optional `voice` (oddvoices voices and `sinsy`), `lyrics_language` (code or name, or `score` to follow the score), `muted`, `solo`, `volume` 0 to 1 } | as each part's Voice menu, lyrics language and mixer controls. Every entry is checked before anything changes (an unknown or ambiguous part, a language for a part not on Sinsy, an unknown language), and the error lists the parts. Resolves when every part it made sing again is ready or failed, or when the agent cancels (the change stays); returns the score summary | untrusted content | a score is loaded |
| `set_score_language` | `language` (code or name, as the user said it) | as "Change lyrics language"; resolves when the Sinsy parts that follow the score are ready or failed; returns the score summary | untrusted content | a score is loaded |
| `control_playback` | `action` (`play`, `pause`, `stop`, `seek`), `seconds` for seek | as the transport; returns state and position, and throws when the browser blocks audio until the user presses Play once | | a score is loaded |
| `download_part` | `part`, `format` (`wav` or `json`) | starts the same download as the part menu; returns the file name. The bytes are not returned: a part's WAV is megabytes | untrusted content (the file name comes from the part name) | a part is ready |

What the design review changed from the plan (each is the skill's rule, in `tool-design.md`):

- `list_samples` is gone: the sample ids are an enum on `load_sample`, so the agent needs no extra call to learn them.
- `set_part_voice`, `set_lyrics_language` for a part and `set_part_mix` became one `update_parts` that takes a list: "mute everyone but the tenor" or "put the alto and bass on Sinsy" is one call, not one per part and setting. The score's language stays its own tool, because it is a different control with a different effect.
- Languages are accepted as the user says them (a code or a name such as "Hebrew"), not only as codes, since the skill asks tools to take raw user input.
- `get_score` drops the title: the app doesn't keep one. Parts are named by the label the page shows instead of a separate id, so what the agent says matches what the user sees.
- Tool names are verbs on things, every description says what the tool does and when to use it, and the loading and changing tools return the score summary so the agent rarely needs `get_score` after them.

Alternatives considered:

- One `do_action` tool with a free-text command: lost; the guidance asks for typed inputs.
- Returning audio as base64 from `download_part`: lost on size; an agent that needs the file reads it from the downloads folder.
- Changing parts and returning at once: lost; the agent would have to poll `get_score` to learn whether Sinsy failed.
- Lyrics editing (including a word's language), tempo and chord splitting as tools: later, once these prove useful (follow-up A.4).

No tool is marked consequential: nothing leaves the browser, and loading a score replaces only what the user could reload. Descriptions say that loading replaces the current score.

### Decision 7: The agent's actions show in the normal UI

There is no agent mode. A tool's effect appears in the controls a person uses (the Voice menu shows "sinsy", the mute button is pressed, the transport plays), and the existing status area announces progress and errors as it does after a click. In phone portrait, where the part list and score share the screen, a tool doesn't change which pane is shown; in landscape and desktop nothing moves either. Playback started by a tool is audible like any other, and the user can stop it from the transport.

### Decision 8: Crawler policy (the user's choice)

robots.txt (this site's block in the root file, Decision 1) and the `robots` meta tag allow every crawler, AI crawlers included: the app is free and GPL-licensed and the user wants it found. The user may prefer to block training crawlers (GPTBot, ClaudeBot, Google-Extended, CCBot) while allowing search and agent fetchers; that is a few lines either way. Cloudflare's `Content-Signal` lines are a proposal few crawlers read; left out.

### Decision 9: Our own checks instead of a hosted score

`npx ax audit` sends the URL to ora's service, which scores it (30 scans a day per IP, exit code 3 on API failure), so a CI gate would fail when their service does. The checks we need are local and specific: files exist and parse, links resolve inside the build, content types are right on the deployed path, tools work. One manual `ax audit` run after deploy (task 6.2) shows what a third-party scorer still flags; its fixes become follow-ups. Since Dec 21 (the user's ask), two report-only CI jobs keep that score in view: the live host after each deploy and daily, and `ax webmcp-audit` on each pull request's page. They write a summary and never fail a run.

### Decision 10: A discovery check that walks the files as an agent would (asked for Dec 20)

The user asked for "a test to ensure the discovery files are working properly". Unit tests on generated files (tasks 1.2, 4.2, 5.1) prove the files are well formed, not that an agent arriving at `vehpus.github.io` can follow them. So one script, `scripts/agent-docs/check-discovery.mjs <host> <base path>`, walks the trail from the host's root, with no third-party service:

1. `/robots.txt`: status 200, `text/plain`, parsed by RFC 9309's rules (groups for the same crawler merged, longest match wins). For `*` and each crawler the policy names (Decision 8), the page, `llms.txt`, the markdown pages, the catalog files and `SKILL.md` under `/singing-synthesis/` are allowed, and this site's `Sitemap:` line is present.
2. `sitemap.xml`: parses, and every `<loc>` answers 200.
3. `llms.txt`: has the format's heading and summary, and every link answers 200 with a fitting content type.
4. `/.well-known/ai-catalog.json` and `/.well-known/ard.json` at the root: 200, `application/json`, no redirect to another host, parse, and contain this site's nested entry; following it reaches `/singing-synthesis/ai-catalog.json`, whose every entry URL answers 200 with a fitting content type. Where the AI Catalog or ARD publishes a JSON Schema, a pinned copy in the repo validates them.
5. The page without JavaScript: one `WebApplication` JSON-LD block that parses, `<link rel="ai-catalog">` and `<link rel="sitemap">` that resolve, the description's links answer 200.

Each failure names the file, the step and what was expected. The script runs in three places:

- **Before deploy (the deploy gate):** the Playwright web server for `@deploy` serves the Pages build under `/singing-synthesis/` and a copy of the root repo's files (checked out in the workflow) at `/`, so a broken file stops the upload.
- **After deploy and daily:** a workflow in this repo runs it against the live `https://vehpus.github.io` after each Pages deploy and on a daily schedule, so a change in the root repo that breaks this site's trail fails here (GitHub emails the failure).
- **In `VehpuS/VehpuS.github.io`:** its CI runs the same script, fetched from this repo at a pinned commit, for every site whose block it holds, before and after its own deploy.

Another site on the host may choose differently. `--closed-to <crawlers>` names the ones its robots block must keep out, while the rest must still get in, and `--no-skill` is for a site that publishes no Agent Skill (added Dec 29 for `VehpuS/choir-lms`, whose owner chose no AI training). Without them the check is as strict as before, and this site runs it without them.

The script has its own unit tests on fixtures: a good set passes, and each kind of break (a missing file, a wrong content type, a robots rule that blocks the page, a nested catalog link that 404s, a cross-host redirect) fails with its message. Alternatives: `ax audit` as the check (a hosted score, not a pass or fail on our trail, Decision 9); Playwright alone (fine for the page, awkward for robots parsing and JSON walking, so Playwright only serves the files and the script does the walking).

The robots.txt parser: a small, well-used package (`robots-parser`) if the user agrees to the dependency, otherwise a parser of our own with RFC 9309's test cases.

### Decision 11: Publishing the Agent Skill three ways (asked for Dec 20)

The user asked for "a publishing workflow" for the skill, with a slide of the three ways an agent gets one: copy the folder (`.claude/skills/`), one command (`npx skills add`), or from a URL (`/.well-known/agent-skills/`). One generated skill, `singing-synthesis`, is published all three ways by one workflow:

- **Copy the folder and one command:** the skill lives in this repo at `skills/singing-synthesis/SKILL.md`, the layout the `skills` CLI (Vercel's) reads from a GitHub repo, so `npx skills add VehpuS/singing-synthesis --skill singing-synthesis` installs it and the folder can be copied as is. The repo also keeps its development skills in `.agents/skills/`; whether `npx skills add VehpuS/singing-synthesis --list` offers those too is checked in task 4.4, and if it does they are kept out of the listing (or the user decides they can stay).
- **From a URL:** the Agent Skills Discovery draft (Cloudflare, v0.2.0, March 2026) puts an index at `/.well-known/agent-skills/index.json` on the host root, listing each skill's `name`, `type` (`skill-md`), `description`, `url` and `digest` (`sha256:` of the file's bytes); clients must refuse a file whose digest doesn't match. The index sits in `VehpuS.github.io` with one entry per site (Decision 1), and the entry's `url` points into this site.
- **Immutable versions so the digest can't go stale:** each release of the skill is served at its own path, `/singing-synthesis/skills/singing-synthesis/<version>/SKILL.md`, and old versions stay served. The root index names a version and its digest, so it stays correct even when it lags behind a new release; it moves to the new version when the root repo next rebuilds. Alternative: one unversioned URL, which breaks every client's digest check from the moment the skill changes until the root index catches up.
- **Version:** `metadata.version` in the skill's front matter. A unit test fails when the skill's content changes without a new version, and when a version's served file changes after release.

The workflow, `publish-agent-skill.yml`, runs on pushes to `main` that change the skill's source, and by hand:

1. Generate the skill and check it: front matter by the Agent Skills specification (`name` 1 to 64 lowercase letters, digits and hyphens, matching its folder; `description` up to 1,024 characters), every link resolves, every tool it names exists.
2. When the version is new: write the versioned copy into `public/skills/singing-synthesis/<version>/`, write this site's index entry (name, type, description, url, digest) to `public/agent-skills-entry.json`, and tag the commit `skill-v<version>` with a GitHub release carrying the skill folder as a `.tar.gz`. The Pages deploy then serves the new version.
3. Ask the root repo to rebuild its index: `VehpuS.github.io`'s workflow builds `index.json` from each site's `agent-skills-entry.json` daily and when dispatched. Dispatching from this repo needs a token with access to the root repo, stored as a secret (the user's step); without it the daily run picks up the new version within a day, and the old version keeps working meanwhile.
4. The discovery check (Decision 10) then follows the root index to this skill, downloads it, verifies the digest and compares name and description with the front matter.

Listing on skills.sh: how skills get there isn't documented on the pages checked; installs by `owner/repo` work without it. Follow-up A.7.

### Decision 12: Standard skills set up the protocols (asked for Dec 20)

The user asked that the plan use "standard skills to set up some of the agent access protocols (ie webmcp, if relevant)". The implementing agent loads these before the tasks they cover, and they are added the way the repo already adds third-party skills: `npx skills add`, pinned with its hash in `skills-lock.json`, with a symlink in `.claude/skills/`.

| Skill | Source | Used for | Status in the repo |
|---|---|---|---|
| Modern Web Guidance | `GoogleChrome/modern-web-guidance` | WebMCP (its `guides/webmcp/`: imperative tools, forms, React integration, annotations), the pre-JavaScript page's HTML and accessibility, structured data | already installed; refreshed before task 2.1, since its WebMCP pages follow Chrome's changes |
| WebMCP Tools skills | `GoogleChromeLabs/webmcp-tools`, folder `webmcp-skills/` (Apache-2.0, "not an officially supported Google product") | designing the tool set, role-playing an agent against it, implementing, auditing and evaluating it (tasks 3.x) | added in task 3.0 with the user's yes |
| `webmcp-evals` CLI | same repo | test cases that check an agent picks the right tool for a request ("load the Hebrew demo" calls `load_sample`) | task 3.8; runs with a built-in LLM agent (needs an API key, the user's) or a Chrome extension agent, so it runs by hand, not in CI |
| WebMCP polyfill | same repo, `demos/shared/webmcp-polyfill.js` | Playwright scenarios in Chromium and WebKit get a WebMCP implementation close to Chrome's, instead of a stub of our own | task 3.7 vendors a pinned copy if its license header and size allow; otherwise the stub stays |
| `agent-ready-website` | ora's skill registry (`npx ax skill agent-ready-website`, checked against a sha256 digest) | a second opinion on the discovery files after task 6.2's audit | read, not installed, unless the user wants it kept |

What the skills say is guidance for the implementing agent, not part of the app: where a skill and this design differ, the checkpoint brings it to the user. Alternatives: writing the tools from the Chrome docs alone (the skills carry the same docs plus the audit and eval steps, and they move with the API); installing every skill found on skills.sh under "webmcp" (unknown authors; only Google's two sources are used).

### Decision 13: Agent stores through a skills-only plugin (asked about Dec 20)

The first draft ruled storefronts out as needing an MCP server. Rechecked after the user asked: Anthropic's directory lists a "plugin bundle" (skills, commands, agents, hooks, MCP references, "whatever the plugin contains") from a public GitHub repository, and ChatGPT's directory guidelines cover "MCP and skills-only plugins". So the app's skill can be listed in both with no server.

- **One plugin folder,** `agent-plugin/`, generated from the same source as the skill: the plugin manifest each store reads (Claude's `.claude-plugin/plugin.json`; ChatGPT's format looked up at task 4.5) and a copy of `skills/singing-synthesis/`, kept in step by the staleness test. Claude's directory picks up each commit on the tracked branch after a scan, so a new skill version reaches the listing without a resubmission.
- **A privacy page,** `privacy.md` and a link from the page: ChatGPT requires a published policy (what is collected, why, who receives it, how long, what controls users have). For this app the honest answer is short: scores, audio and settings stay in the browser, and the site's host (GitHub Pages) keeps its own logs.
- **Submitting is the user's step:** Claude's needs a paid Claude plan and the developer portal (the first organization to submit a repository folder owns the listing); ChatGPT's needs identity verification in the OpenAI Platform dashboard and a support contact. Both accept their directory terms. The plan prepares everything up to the submit button (task 7.5).
- **Meta Muse** wasn't checked; the slide lists it as "API or MCP". Follow-up A.8.
- **Name:** the listings use the product's name, MusicXML Singer (chosen Dec 20 for the launch); the skill's id stays `singing-synthesis`, after the repository.

### Decision 14: A website-only poppy.json (asked about Dec 20)

The first draft ruled Poppy out as being about customer accounts. Poppy 1.0 needs only `protocol_version`, `organization` (`name`, `domain`) and at least one of `agent`, `apis` or `web`; without `auth` a company "can offer signed-out Sessions", and with a `web` object and no browser-session endpoint, personal agents "browse the site as ordinary signed-out visitors". So a three-field file at `https://vehpus.github.io/.well-known/poppy.json` is valid and costs little.

- It speaks for the whole host: `organization.domain` must be the host that serves it, and Poppy has no per-path scope, so it names the user as the organization and covers every site on `vehpus.github.io`. It lives in the root repo beside the other host files, not in this site's block.
- What it gains is uncertain: the spec leaves it to each personal agent which companies it uses the protocol with, and says nothing of how one treats a website-only file. Its value is telling personal agents (Meta Muse among them) that browsing is welcome.
- The rest of the 1.0 spec (the last part of the page wasn't read) is checked at task 5.2, and the discovery check validates the file.

## What emulation can't verify

- WebMCP in a real browser with a real agent: Chrome with the WebMCP testing flag and the Model Context Tool Inspector extension, loading a sample and switching a part to Sinsy through the tools (task 7.1). Playwright tests use a stub `modelContext`, so they prove our tools, not Chrome's.
- How real fetchers read the deployed page: an LLM fetch tool and a non-JavaScript fetch of the live URL, Google's Rich Results Test on the JSON-LD (task 7.2).
- The loading page on a slow phone connection: on an iPhone (Safari) and an Android phone with a throttled network, the description shows, reads well in both colour schemes and gives way to the app without a jump (task 7.3). Safari has no WebMCP, so iPhone checks only the description.

## Risks / Trade-offs

- WebMCP's API is still moving; a later Chrome may rename or reshape what `use-webmcp-tool` wraps. Feature detection keeps the app working; the tools may stop appearing until the package is updated.
- ARD and ai-catalog are months old; their schema may change. The catalog is generated, so a change is one template.
- llms.txt and markdown pages may go unread (Ahrefs' data). They cost little and also serve as plain docs.
- The description in `#root` is seen by people on slow loads; it has to stay accurate, which Decision 3's single source and staleness test cover.
- Tools that drive playback make sound without a click. Browsers block audio until a user gesture; a tool call may not count as one, so `control_playback` throws an error that says the user needs to tap play once when the audio context is suspended.
