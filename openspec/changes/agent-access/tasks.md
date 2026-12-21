# Tasks: Agent access without a backend

Checkpoint with the user after each numbered subtask (openspec/changes/CLAUDE.md). Decision 1 (root files) was made Dec 20: the subpath plus a `VehpuS.github.io` repo with rules per site; the user created that repo the same day. The user approved the plan on Dec 21, with the suggested defaults: no origin trial yet (4), allow all crawlers (8). Still asked at the step: the skill installs (12) before 3.0, `use-webmcp-tool` (5) before 3.1, `robots-parser` before 6.4.1.

## 1. One source for agent-facing text

- [x] 1.1 `src/agentDocs/content.ts`: the app's facts once (name, descriptions, features, steps, limits, privacy, links, the site's absolute URL as one constant), the language count from `src/sinsy/languages.json`, the samples from `src/samples/index.ts`. Unit test that the counts and samples match their sources.
  - The language count is `SINSY_LANGUAGE_COUNT` (119: languages.json's 141 voices less accents and writings), as the Voice menu and About say. Samples get an id from their file name (`satb-short`, `language-he`). Tests also tie the name to `.env.production`, the description to the meta tag, and the address to `og:url` and the Pages build's `--base`.
- [x] 1.2 `scripts/agent-docs/generate.mjs` writes `public/llms.txt`, `public/about.md`, `public/use.md`, `public/agents.md` (empty tool list until 3.x) and `public/sitemap.xml`; `npm run agent-docs` runs it. Check llms.txt's format against the current llmstxt.org page before writing it. Unit test: the files regenerated in memory equal the checked-in ones (`UPDATE_AGENT_DOCS=1` rewrites them), and every link in `llms.txt` and the sitemap resolves to a file in `public/` or the page.
  - Done as `src/agentDocs/generate.ts` (renderers) and `generated.test.ts` (compares `public/` with them; `npm run agent-docs` sets `UPDATE_AGENT_DOCS=1` and rewrites them), the same pattern as the demo uscores, because CI's Node 20 can't import `content.ts` from a plain `.mjs` script. llms.txt follows llmstxt.org v2.1 (checked Dec 21): one H1, a blockquote, a `Base URL:` line, link lists under H2s; a subpath file is allowed. `agents.md` says no tools are offered until 3.6 lists them. No `lastmod` in the sitemap, so the files only change when the content does.

## 2. The page without JavaScript

- [ ] 2.1 Vite plugin (`transformIndexHtml`) that puts the generated description inside `#root` and the `WebApplication` JSON-LD, `<link rel="sitemap">` and `robots` meta tag in `<head>`, in dev and build. Unit test on the transformed HTML (one `h1`, the links, JSON-LD parses and its name and description equal the title and meta description).
- [ ] 2.2 Style the description as a loading page in the existing inline `<style>` (token colours in both schemes, system font, 40 rem column, safe-area padding, 44 px link targets); extend `src/theme/indexHtml.test.ts` so its colours stay in step with the tokens.
- [ ] 2.3 Fast-lane scenarios with JavaScript disabled (Chromium and WebKit, three viewports): the description shows; axe in both schemes finds nothing; no sideways scroll. With JavaScript on: the description is gone once the empty state shows. Write the JavaScript-off scenario first and see it fail on today's page.

## 3. Tools in the page (WebMCP)

- [ ] 3.0 With the user's yes, add the WebMCP Tools skills from `GoogleChromeLabs/webmcp-tools` (`webmcp-skills/`) with `npx skills add`, pinned in `skills-lock.json` and linked in `.claude/skills/`, and refresh `modern-web-guidance` (Decision 12). Use the design skill to review Decision 6's tool set before 3.1, and note any change in design.md.
- [ ] 3.1 Ask the user about `use-webmcp-tool` (Decision 5); install it, or write `src/agentTools/useAgentTool.ts` over `document.modelContext` with feature detection, `enabled` and `AbortSignal` clean-up. A test helper `fakeModelContext()` records registrations and runs `execute`. Unit test: nothing registers and nothing is logged without `document.modelContext`.
- [ ] 3.2 `list_samples`, `load_sample`, `load_musicxml` (5 MB limit, the upload's error messages), registered from `App`. Unit tests through the fake: each result, and that the page shows the loaded score before the call resolves.
- [ ] 3.3 `get_score` (read-only, untrusted content) and part lookup by id or unique name, with the error that lists the parts. Unit tests.
- [ ] 3.4 `set_part_voice`, `set_lyrics_language` (score or part, error for oddvoices parts) resolving on ready or failed, honouring the call's `signal`. Unit tests with the fake synthesis clients, including a Sinsy failure and a cancelled wait.
- [ ] 3.5 `set_part_mix`, `control_playback` (error when audio is blocked until the user interacts), `download_part_audio` (`enabled` only while a part is ready). Unit tests.
- [ ] 3.6 `agents.md` and `SKILL.md` list the tools from their definitions (names, descriptions, inputs), so they can't drift; regenerate the docs.
- [ ] 3.7 Fast-lane scenarios with the WebMCP Tools polyfill (pinned copy) or, if it can't be vendored, a stub `document.modelContext`, added by `addInitScript` (Chromium and WebKit, three viewports): load the Hebrew demo, switch a choir part to Sinsy and wait, mute the alto in phone portrait with the pane unchanged, play and pause; each step checked in the visible controls. The stub calls `execute` the way Chrome does (input object, `{ signal }`).

- [ ] 3.8 Run the WebMCP Tools audit skill on the finished tools and fix what it finds that fits this design; write `webmcp-evals` cases (one per tool, from requests a singer would make) in `e2e/webmcp-evals/`, run them once by hand with the user's agent or API key, and record the results here.

## 4. Agent Skill and catalog content

- [ ] 4.1 `skills/singing-synthesis/SKILL.md`, written with Anthropic's `skill-creator` skill (Agent Skills format, `metadata.version` 1.0.0: name, description, when to use, steps in the browser with and without WebMCP, what the app can't do: no server, no accounts, audio stays in the browser). Generated from the same source; unit tests for the front matter rules and for "content changed, version didn't".
- [ ] 4.2 Generate this site's `public/ai-catalog.json` and `public/ard.json` (served under `/singing-synthesis/`, linked from the page with `<link rel="ai-catalog">`): the web app, the docs, the skill and the in-page tools, no server. Check the field names against the current ARD and AI Catalog specification and examples when writing it; the schema is months old. Unit test: both parse, every URL is `https` on the site and resolves in the build.
- [ ] 4.4 Skill publishing workflow (Decision 11): `.github/workflows/publish-agent-skill.yml` writes the versioned copy into `public/skills/singing-synthesis/<version>/`, this site's index entry (`public/agent-skills-entry.json`, with the SHA-256 digest), tags `skill-v<version>` and makes a release with the folder as `.tar.gz`. Check whether `npx skills add VehpuS/singing-synthesis --list` also offers the development skills in `.agents/skills/` (with `DISABLE_TELEMETRY=1`, and the user's yes to running that CLI), and keep them out of the listing if it does. Unit tests: a released version's file never changes; the entry's digest equals the file's.
- [ ] 4.5 Agent store plugin (Decision 13): `agent-plugin/` with Claude's `.claude-plugin/plugin.json` and ChatGPT's manifest (look up its current format), a generated copy of the skill, and `public/privacy.md` linked from the page and `llms.txt` (list every host the built site loads anything from, checked in the build, so the page is true). Unit tests: the copy equals the skill, the manifests parse. Validate the Claude bundle with the checks in its pre-submission checklist.
- [ ] 4.3 Checkpoint before the root repo work (Decision 8 was approved with the plan on Dec 21; the user created `VehpuS/VehpuS.github.io` on Dec 20).

## 5. Root files (after 4.3)

- [ ] 5.1 Generate this site's robots.txt block (Decision 8: one group per crawler named, `Allow: /singing-synthesis/`, its `Sitemap:` line) between `# begin singing-synthesis` and `# end singing-synthesis` lines, and its root catalog entry (a nested `application/ai-catalog+json` entry pointing to `/singing-synthesis/ai-catalog.json`), into `agent-docs-root/` (not deployed). Unit test: the block has only rules under `/singing-synthesis/` and the entry parses.
- [ ] 5.2 A pull request in `VehpuS/VehpuS.github.io` (created by the user Dec 20) (attached with the user's yes) adding `robots.txt` built from per-site blocks, `/.well-known/ai-catalog.json` and `ard.json` listing one nested entry per site, a short README saying each site owns its block, and a Pages workflow with no Jekyll so `.well-known/` is served. The root repo's CI checks the joined file: every block keeps to its own path, and it warns when one block names a crawler that another block covers only through `*`. Its CI also runs the discovery check (6.4) for every site it holds a block for, before and after deploy.

## 6. Deployed checks and docs

- [ ] 6.1 `@deploy` scenarios: under `/singing-synthesis/`, every agent-facing file loads with status 200 and its content type; the page without JavaScript has the description and JSON-LD.
- [ ] 6.2 After deploy, run `npx ax audit https://vehpus.github.io/singing-synthesis/` once by hand and record its score and top fixes here. Also read ora's `agent-ready-website` skill against our files (Decision 12), and run `npx ax generate-files` for the site into a scratch folder and compare its `ard.json` and `ai-catalog.json` with ours field by field (it follows ora's reading of the specs, as the user's screenshot of Dec 20 shows); new fixes become follow-ups.
- [ ] 6.3 README ("How agents can use the app": the files, the tools, how to try them with Chrome's WebMCP flag), `CLAUDE.md` (`npm run agent-docs`, the staleness test), e2e README.
- [ ] 6.4 The discovery check (Decision 10), written test first. 6.4.1: `scripts/agent-docs/check-discovery.mjs` with unit tests on fixtures (a good set passes; a missing file, a wrong content type, a robots rule hiding the page, a dead nested catalog link, a cross-host redirect, a skill whose digest doesn't match and a `poppy.json` whose domain isn't the host each fail with their message); ask about `robots-parser` first. 6.4.2: the deploy gate serves the Pages build and a checkout of `VehpuS/VehpuS.github.io` together and runs the check. 6.4.3: a workflow that runs it against the live host after each Pages deploy and daily. Each failure names the file and the step.

## 7. Manual checks (the user)

- [ ] 7.1 In Chrome with `chrome://flags/#enable-webmcp-testing` and the Model Context Tool Inspector extension, ask for "load the Hebrew demo and play it" and "switch the bass of the choir sample to Sinsy", and watch the page follow.
- [ ] 7.2 Fetch the live page with an LLM tool that doesn't run JavaScript (for example a chat assistant's web fetch) and ask what the app does; run Google's Rich Results Test on the URL.
- [ ] 7.3 On an iPhone (Safari) and an Android phone with a slow network (or Low Data Mode), reload: the loading description reads well in light and dark and gives way to the app without a jump.
- [ ] 7.4 Install the skill all three ways (copy `skills/singing-synthesis/`, `npx skills add VehpuS/singing-synthesis --skill singing-synthesis`, and from `https://vehpus.github.io/.well-known/agent-skills/index.json` in an agent that reads it) and ask an agent to load the Hebrew demo with it.
- [ ] 7.5 Submit the plugin: to Anthropic's directory from the developer portal (paid Claude plan), and to ChatGPT's after identity verification in the OpenAI Platform dashboard. Both are yours to accept terms for; everything up to the submit button is ready from task 4.5.

## Follow-ups

- [ ] A.1 A local MCP server and CLI (`npx …`) that runs the Sinsy engine's Node build (and oddvoices, if it builds for Node) on the user's machine: MusicXML in, one WAV per part out. Needs no backend, but an npm package (the user's npm account), then a `server.json` in the MCP Registry under `io.github.vehpus/…` and an entry in the catalog. A change of its own.
- [ ] A.2 `load_score_from_url`: fetch MusicXML from a URL the agent gives (CORS limits which hosts work; treat the content as untrusted). Seen while choosing the tool set.
- [ ] A.3 WebMCP origin trial token (Decision 4), once the user wants visitors' Chrome agents to see the tools; the trial's origin is `https://vehpus.github.io`, so it covers every project site on that host.
- [ ] A.4 More tools: edit lyrics (and a word's language), tempo, chord splitting, once 3.x shows how agents use the first set.
- [ ] A.5 Other sites on `vehpus.github.io` can add their own robots.txt block and catalog entry to `VehpuS.github.io` the same way; each is a change in that site's repo.
- [ ] A.7 List the skill on skills.sh, once how a skill gets listed there is clear (not documented on the pages checked Dec 20).
- [ ] A.8 Meta Muse: check whether it lists anything without an API or MCP server.
